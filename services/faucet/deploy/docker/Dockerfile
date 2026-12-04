# Qaspa Faucet - Production Dockerfile
# Multi-stage build for minimal final image
#
# IMPORTANT: This Dockerfile must be built from the PARENT qaspa repo directory
# because the faucet depends on local kaspa-* crates.
#
# Build command (from qaspa repo root):
#   docker build -f services/faucet/deploy/docker/Dockerfile -t qaspa-faucet:latest .
#
# Or using docker-compose from faucet directory:
#   docker-compose -f deploy/compose/docker-compose.yml build

# =============================================================================
# Stage 1: Build environment
# =============================================================================
FROM rust:1.93-bookworm AS builder

# Install build dependencies
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    protobuf-compiler \
    cmake \
    clang \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /build

# Copy the entire qaspa repo (needed for local path dependencies)
COPY . .

WORKDIR /build/services/faucet

# Build release binary with optimizations
ENV CARGO_INCREMENTAL=0
ENV RUSTFLAGS="-C target-cpu=native"

RUN cargo build --release --bin qaspa-faucet

# =============================================================================
# Stage 2: Runtime environment
# =============================================================================
FROM debian:bookworm-slim AS runtime

# Install runtime dependencies
RUN apt-get update && apt-get install -y \
    ca-certificates \
    libssl3 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --user-group --shell /bin/false faucet

# Copy binary from builder
COPY --from=builder /build/services/faucet/target/release/qaspa-faucet /usr/local/bin/

# Copy default config
COPY --from=builder /build/services/faucet/config/default.toml /etc/qaspa-faucet/default.toml

# Create directories for runtime
RUN mkdir -p /var/log/qaspa-faucet /var/lib/qaspa-faucet \
    && chown -R faucet:faucet /var/log/qaspa-faucet /var/lib/qaspa-faucet /etc/qaspa-faucet

# Switch to non-root user
USER faucet

# Set environment defaults
ENV RUST_LOG=info
ENV FAUCET__SERVER__HOST=0.0.0.0
ENV FAUCET__SERVER__PORT=8080

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["/usr/local/bin/qaspa-faucet", "--health-check"] || exit 1

# Expose port
EXPOSE 8080

# Run the faucet
ENTRYPOINT ["/usr/local/bin/qaspa-faucet"]
CMD ["--config", "/etc/qaspa-faucet"]
