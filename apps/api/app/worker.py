from celery import Celery

from .config import get_settings

settings = get_settings()
celery = Celery("registrymesh", broker=settings.redis_url, backend=settings.redis_url)
celery.conf.update(task_serializer="json", result_serializer="json", accept_content=["json"], task_track_started=True)


@celery.task(bind=True)
def connector_sync(self, connector_id: str) -> dict:
    return {"job_id": self.request.id, "connector_id": connector_id, "status": "fixture connector ready"}
