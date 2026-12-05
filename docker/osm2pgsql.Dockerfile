FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends osm2pgsql && rm -rf /var/lib/apt/lists/*
