package exercises

import (
	"context"
	"log/slog"
	"net"
	"net/http"
	"time"
)

// ServerConfig configures timeouts and structured logging for an HTTP server.
type ServerConfig struct {
	Addr              string
	ReadHeaderTimeout time.Duration
	ReadTimeout       time.Duration
	WriteTimeout      time.Duration
	IdleTimeout       time.Duration
	Logger            *slog.Logger
}

// NewHTTPServer constructs a hardened *http.Server with Slowloris ReadHeaderTimeout
// protection and slog structured request middleware.
func NewHTTPServer(cfg ServerConfig, handler http.Handler) *http.Server {
	panic("TODO: implement NewHTTPServer with Slowloris ReadHeaderTimeout and slog middleware")
}

// ServeWithGracefulShutdown runs srv on ln until ctx is cancelled, then drains
// active connections cleanly within shutdownTimeout and wraps any errors via %w.
func ServeWithGracefulShutdown(
	ctx context.Context,
	srv *http.Server,
	ln net.Listener,
	logger *slog.Logger,
	shutdownTimeout time.Duration,
) error {
	panic("TODO: implement ServeWithGracefulShutdown respecting ctx cancellation and %w wrapping")
}
