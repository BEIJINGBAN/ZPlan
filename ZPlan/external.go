package main

import (
	"encoding/json"
	"net/http"
	"strings"
)

var catalog []M

func external(w http.ResponseWriter, r *http.Request, x M, run func(string) []M, one func(string) M) {
	mcp := r.URL.Path != "/api/v1"
	id := x["id"]
	send := func(o any) { json.NewEncoder(w).Encode(o) }
	rpc := func(result any) { send(M{"jsonrpc": "2.0", "id": id, "result": result}) }
	answer := func(o any, status int) {
		if mcp {
			b, _ := json.Marshal(o)
			rpc(M{"content": []M{{"type": "text", "text": string(b)}}, "isError": status >= 400})
		} else {
			w.WriteHeader(status)
			send(o)
		}
	}
	op, _ := x["op"].(string)
	if mcp {
		method, _ := x["method"].(string)
		params, _ := x["params"].(M)
		switch method {
		case "initialize":
			version, _ := params["protocolVersion"].(string)
			if version != "2025-03-26" && version != "2025-06-18" {
				version = "2025-11-25"
			}
			rpc(M{"protocolVersion": version, "serverInfo": M{"name": "ZPlan", "version": "3.0"}, "capabilities": M{"tools": M{}}})
			return
		case "server/discover":
			rpc(M{"supportedVersions": []string{"2026-07-28"}, "capabilities": M{"tools": M{}}})
			return
		case "notifications/initialized":
			w.WriteHeader(202)
			return
		case "ping":
			rpc(M{})
			return
		case "tools/list":
			rpc(M{"tools": catalog})
			return
		case "tools/call":
			op, _ = params["name"].(string)
			args, _ := params["arguments"].(M)
			clear(x)
			for k, v := range args {
				x[k] = v
			}
		default:
			send(M{"jsonrpc": "2.0", "id": id, "error": M{"code": -32601, "message": "Unknown method"}})
			return
		}
	}
	auth := r.Header.Get("Authorization")
	if !strings.HasPrefix(auth, "Bearer gp_") {
		answer(M{"error": "Bearer token required"}, 401)
		return
	}
	x["secret"] = hash(strings.TrimPrefix(auth, "Bearer "))
	g := one("grant")
	if g == nil {
		answer(M{"error": "Invalid token"}, 401)
		return
	}
	x["space"] = g["space"]
	k := "ext_" + op
	if q[k] == "" {
		answer(M{"error": "Unknown tool"}, 400)
		return
	}
	if strings.HasPrefix(op, "list_") {
		answer(run(k), 200)
		return
	}
	if g["scope"] != "write" {
		answer(M{"error": "Read only"}, 403)
		return
	}
	if op == "create_task" {
		for k, v := range (M{"s": 1, "r": 1, "t": 0, "start": "", "due": "", "note": ""}) {
			if _, exists := x[k]; !exists {
				x[k] = v
			}
		}
	}
	row := one(k)
	if row == nil {
		answer(M{"error": "Invalid fields, stale revision or insufficient permission"}, 409)
		return
	}
	answer(row, 200)
}
