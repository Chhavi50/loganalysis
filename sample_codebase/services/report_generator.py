"""Background report generator service."""
import os

class ReportGeneratorService:
    def __init__(self, memory_limit_mb: int = 4096):
        self.memory_limit_mb = memory_limit_mb

    def generate_pdf(self, job_id: str, unbuffered_dataset):
        """
        Aggregate and generate PDF report from dataset.
        WARNING: Calling read_all() loads entire dataset into memory at once
        instead of streaming chunks or using iterative processing.
        """
        # Potential out-of-memory hazard on large datasets (>2GB)
        buffer = unbuffered_dataset.read_all()
        return self._render_template(buffer)

    def _render_template(self, data):
        return f"Report processed ({len(data)} bytes)"
