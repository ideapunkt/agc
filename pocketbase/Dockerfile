# PocketBase for local development. Pin the same version Coolify will run.

FROM alpine:3.21 AS fetch

ARG PB_VERSION=0.28.4
ARG TARGETARCH

RUN apk add --no-cache ca-certificates unzip curl

WORKDIR /tmp/pb

RUN case "${TARGETARCH}" in \
      amd64) PB_ARCH=amd64 ;; \
      arm64) PB_ARCH=arm64 ;; \
      arm)   PB_ARCH=armv7 ;; \
      *) echo "Arquitectura no soportada: ${TARGETARCH}" >&2; exit 1 ;; \
    esac && \
    curl -fsSL -o pb.zip \
      "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${PB_ARCH}.zip" && \
    unzip -q pb.zip pocketbase && \
    chmod +x pocketbase

FROM alpine:3.21

RUN apk add --no-cache bash ca-certificates curl wget && \
    curl -1sLf 'https://dl.cloudsmith.io/public/infisical/infisical-cli/setup.alpine.sh' | bash && \
    apk add infisical && \
    adduser -D -H -u 10001 pocketbase

COPY --from=fetch /tmp/pb/pocketbase /usr/local/bin/pocketbase
COPY pocketbase/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY scripts/with-infisical.sh /usr/local/bin/with-infisical
RUN chmod +x /usr/local/bin/docker-entrypoint.sh /usr/local/bin/with-infisical && \
    mkdir -p /pb/pb_data && chown -R pocketbase:pocketbase /pb

USER pocketbase
ENV HOME=/tmp
WORKDIR /pb
EXPOSE 8090

HEALTHCHECK --interval=10s --timeout=3s --start-period=8s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8090/api/health || exit 1

ENTRYPOINT ["with-infisical", "docker-entrypoint.sh"]
CMD ["serve", "--http=0.0.0.0:8090", "--dir=/pb/pb_data"]
