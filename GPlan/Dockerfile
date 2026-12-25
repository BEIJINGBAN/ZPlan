FROM scratch
COPY gplan /gplan
COPY --chown=65532:65532 data /data
USER 65532:65532
ENV ORBIT_ADDR=:8080 ORBIT_DB=/data/orbit.db
ENTRYPOINT ["/gplan"]
