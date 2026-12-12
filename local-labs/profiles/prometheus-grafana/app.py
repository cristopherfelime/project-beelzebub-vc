"""Synthetic metrics service for the prometheus-grafana local lab (stdlib only)."""

from __future__ import annotations

from http.server import BaseHTTPRequestHandler, HTTPServer

STATE = {"saturation": 0.25, "p50_ms": 22.0, "p95_ms": 48.0, "p99_ms": 72.0, "rejected": 0}


class MetricsHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/metrics":
            body = (
                "# HELP lab_saturation_ratio Synthetic worker saturation ratio.\n"
                "# TYPE lab_saturation_ratio gauge\n"
                f"lab_saturation_ratio {STATE['saturation']}\n"
                "# HELP lab_admission_rejected_total Requests shed by admission control.\n"
                "# TYPE lab_admission_rejected_total counter\n"
                f"lab_admission_rejected_total {STATE['rejected']}\n"
            ).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; version=0.0.4")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok\n")

    def log_message(self, format: str, *args: object) -> None:
        return


if __name__ == "__main__":
    HTTPServer(("0.0.0.0", 8090), MetricsHandler).serve_forever()
