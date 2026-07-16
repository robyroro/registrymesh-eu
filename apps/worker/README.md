# Worker service

The Compose `worker` service reuses the API image and launches `celery -A app.worker.celery worker`. Jobs receive identifiers rather than browser sessions and use the same database, connector, and storage boundaries.
