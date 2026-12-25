package main

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"embed"
	"encoding/json"
	"fmt"
	_ "github.com/mattn/go-sqlite3"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"
)

//go:embed web/* tools.json queries.json drizzle/*.sql
var files embed.FS
var db *sql.DB
var q map[string]string

func hash(key string) string { return fmt.Sprintf("%x", sha256.Sum256([]byte(key))) }
func token() string          { var b [32]byte; rand.Read(b[:]); return fmt.Sprintf("%x", b) }
func check(err error) {
	if err != nil {
		log.Fatal(err)
	}
}
func main() {
	path := os.Getenv("ORBIT_DB")
	if path == "" {
		path = "orbit.db"
	}
	var err error
	db, err = sql.Open("sqlite3", path+"?_journal_mode=WAL&_busy_timeout=5000")
	check(err)
	db.SetMaxOpenConns(1)
	var v int
	check(db.QueryRow("pragma user_version").Scan(&v))
	if v == 0 {
		schema, _ := files.ReadFile("drizzle/0000_orbit.sql")
		_, err = db.Exec("BEGIN;" + string(schema) + "\nPRAGMA user_version=1;COMMIT;")
		check(err)
	}
	if v < 2 {
		schema, _ := files.ReadFile("drizzle/0001_members.sql")
		_, err = db.Exec("BEGIN;" + string(schema) + "\nPRAGMA user_version=2;COMMIT;")
		check(err)
	}
	if v < 3 {
		schema, _ := files.ReadFile("drizzle/0002_gplan.sql")
		_, err = db.Exec("BEGIN;" + string(schema) + "\nPRAGMA user_version=3;COMMIT;")
		check(err)
	}
	if v < 4 {
		schema, _ := files.ReadFile("drizzle/0003_labels.sql")
		_, err = db.Exec("BEGIN;" + string(schema) + "\nPRAGMA user_version=4;COMMIT;")
		check(err)
	}
	if v < 5 {
		schema, _ := files.ReadFile("drizzle/0004_cycles.sql")
		_, err = db.Exec("BEGIN;" + string(schema) + "\nPRAGMA user_version=5;COMMIT;")
		check(err)
	}
	if v < 6 {
		schema, _ := files.ReadFile("drizzle/0005_sync.sql")
		_, err = db.Exec("BEGIN;" + string(schema) + "\nPRAGMA user_version=6;COMMIT;")
		check(err)
	}
	if v < 7 {
		schema, _ := files.ReadFile("drizzle/0006_users.sql")
		_, err = db.Exec("BEGIN;" + string(schema) + "\nPRAGMA user_version=7;COMMIT;")
		check(err)
	}
	if v < 8 {
		schema, _ := files.ReadFile("drizzle/0007_tags.sql")
		_, err = db.Exec("BEGIN;" + string(schema) + "\nPRAGMA user_version=8;COMMIT;")
		check(err)
	}
	tools, _ := files.ReadFile("tools.json")
	check(json.Unmarshal(tools, &catalog))
	b, _ := files.ReadFile("queries.json")
	check(json.Unmarshal(b, &q))
	web, _ := fs.Sub(files, "web")
	http.Handle("/", http.FileServer(http.FS(web)))
	http.HandleFunc("/api", api)
	http.HandleFunc("/api/v1", api)
	http.HandleFunc("/mcp", api)
	http.HandleFunc("/mcp/external", api)
	addr := os.Getenv("ORBIT_ADDR")
	if addr == "" {
		addr = "127.0.0.1:8080"
	}
	log.Fatal((&http.Server{Addr: addr, ReadTimeout: 15e9, WriteTimeout: 20e9, IdleTimeout: 60e9}).ListenAndServe())
}

type M = map[string]any

func derive(pass, salt string) string {
	var key []byte
	for i := 0; i < 6; i++ {
		key, _ = pbkdf2.Key(sha256.New, pass, []byte(salt), 100000, 32)
		pass = string(key)
	}
	return fmt.Sprintf("%x", key)
}

var username = regexp.MustCompile("^[a-zA-Z0-9_.-]{3,32}$")
var slots = make(chan int, 2)

func api(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	var x M
	if r.Method != "POST" || !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") || json.NewDecoder(http.MaxBytesReader(w, r.Body, 180000)).Decode(&x) != nil || x == nil {
		w.WriteHeader(400)
		return
	}
	str := func(k string) string { s, _ := x[k].(string); return s }
	op := str("op")
	pass, old, key := str("password"), str("old"), str("key")
	delete(x, "password")
	delete(x, "old")
	delete(x, "key")
	x["sid"] = ""
	if c, e := r.Cookie("orbit"); e == nil {
		x["sid"] = hash(c.Value)
	}
	var tx *sql.Tx
	run := func(k string) []M {
		b, _ := json.Marshal(x)
		var rows *sql.Rows
		var err error
		if tx != nil {
			rows, err = tx.Query(q[k], string(b))
		} else {
			rows, err = db.Query(q[k], string(b))
		}
		if err != nil {
			panic(err)
		}
		defer rows.Close()
		cols, _ := rows.Columns()
		res := []M{}
		for rows.Next() {
			m := M{}
			a := make([]any, len(cols))
			for i := range a {
				a[i] = new(any)
			}
			if err := rows.Scan(a...); err != nil {
				panic(err)
			}
			for i, k := range cols {
				m[k] = *a[i].(*any)
			}
			if encoded, ok := m["extra_tags"].(string); ok {
				var tags []int
				if err := json.Unmarshal([]byte(encoded), &tags); err != nil {
					panic(err)
				}
				m["extra_tags"] = tags
			}
			res = append(res, m)
		}
		if rows.Err() != nil {
			panic(rows.Err())
		}
		return res
	}
	defer func() {
		if e := recover(); e != nil {
			log.Print(e)
			w.WriteHeader(500)
		}
	}()
	one := func(k string) M {
		a := run(k)
		if len(a) == 0 {
			return nil
		}
		return a[0]
	}
	send := func(o any) { json.NewEncoder(w).Encode(o) }
	cookie := func(t string, age int) {
		http.SetCookie(w, &http.Cookie{Name: "orbit", Value: t, Path: "/", HttpOnly: true, Secure: r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https", SameSite: http.SameSiteStrictMode, MaxAge: age})
	}
	if r.URL.Path != "/api" {
		external(w, r, x, run, one)
		return
	}
	switch op {
	case "issue":
		if one("me") == nil {
			w.WriteHeader(401)
			return
		}
		key := "gp_" + token()
		x["secret"] = hash(key)
		issued := one(op)
		if issued == nil {
			w.WriteHeader(409)
			return
		}
		send(M{"token": key, "id": issued["id"]})
	case "logout":
		one(op)
		cookie("", -1)
		send(M{})
	case "register", "login", "password", "createUser", "activate":
		if op == "activate" && (old == pass || len(old) > 512) {
			w.WriteHeader(400)
			return
		}
		if len([]rune(pass)) < 8 || len([]rune(pass)) > 128 || op != "password" && !username.MatchString(str("login")) {
			w.WriteHeader(400)
			return
		}
		select {
		case slots <- 1:
			defer func() { <-slots }()
		default:
			w.WriteHeader(429)
			return
		}
		ip, _, _ := net.SplitHostPort(r.RemoteAddr)
		x["bucket"] = hash(ip + "#" + op)
		if one("limit") == nil {
			w.WriteHeader(429)
			return
		}
		if time.Now().UnixNano()%20 == 0 {
			db.Exec(q["cleanup"])
			db.Exec(q["cleanAttempts"])
		}
		if op == "register" || op == "createUser" {
			if strings.TrimSpace(str("name")) == "" || len([]rune(str("name"))) > 32 {
				w.WriteHeader(400)
				return
			}
			x["legacy"] = ""
			if key != "" {
				x["legacy"] = hash(key)
			}
			x["salt"] = token()
			x["digest"] = derive(pass, str("salt"))
			row := one(op)
			if row == nil {
				w.WriteHeader(409)
				return
			}
			if op == "createUser" {
				send(row)
				return
			}
			x["uid"] = row["id"]
		} else {
			k := "lookup"
			pw := pass
			if op == "activate" {
				pw = old
			}
			if op == "password" {
				k = "credentials"
				pw = old
			}
			row := one(k)
			salt, _ := row["salt"].(string)
			dig := derive(pw, salt)
			if row == nil || subtle.ConstantTimeCompare([]byte(dig), []byte(row["digest"].(string))) != 1 {
				w.WriteHeader(401)
				return
			}
			x["uid"] = row["id"]
			x["digest"] = dig
			if op == "login" && row["must_change"] == int64(1) {
				send(M{"mustChange": true})
				return
			}
			if op == "password" || op == "activate" {
				x["previous"] = dig
				x["salt"] = token()
				x["digest"] = derive(pass, str("salt"))
				if one(op) == nil {
					w.WriteHeader(409)
					return
				}
			}
		}
		t := token()
		x["newtoken"] = hash(t)
		age := 0
		x["ttl"] = 43200
		if x["remember"] == true {
			age = 2592000
			x["ttl"] = age
		}
		if one("session") == nil {
			w.WriteHeader(401)
			return
		}
		cookie(t, age)
		send(M{"ok": true})
	case "load":
		var err error
		tx, err = db.Begin()
		if err != nil {
			panic(err)
		}
		defer tx.Rollback()
		out := M{"me": run("me")}
		if len(out["me"].([]M)) == 0 {
			w.WriteHeader(401)
			return
		}
		for _, k := range strings.Fields("spaces inbox") {
			out[k] = run(k)
		}
		if str("space") != "" {
			ks := "cursor cycles labels keys members pending projects legacyMembers "
			if x["since"] != nil {
				ks += "delta deltaComments"
			} else {
				ks += "tasks comments"
			}
			for _, k := range strings.Fields(ks) {
				out[k] = run(k)
			}
		}
		if x["history"] == true {
			out["logs"] = run("logs")
			out["oldHistory"] = run("oldHistory")
		}
		tx.Commit()
		send(out)
	case "cycleCreate", "cycleEdit", "patch", "label", "revoke", "profile", "accept", "decline", "invite", "cancel", "remove", "changeRole", "revokeLegacy", "project", "create", "update", "move", "delete", "comment", "restore", "oldSnapshot":
		if one("me") == nil {
			w.WriteHeader(401)
			return
		}
		row := one(op)
		if row == nil {
			w.WriteHeader(409)
			return
		}
		send(row)
	default:
		w.WriteHeader(400)
	}
}
