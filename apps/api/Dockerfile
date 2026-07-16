FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN groupadd --system registrymesh && useradd --system --gid registrymesh --create-home registrymesh
WORKDIR /app
COPY apps/api/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY apps/api ./apps/api
COPY packages/entity-resolution ./packages/entity-resolution
RUN mkdir -p /app/storage && chown -R registrymesh:registrymesh /app
USER registrymesh
ENV PYTHONPATH=/app/apps/api:/app/packages/entity-resolution
EXPOSE 8000
CMD ["sh", "-c", "alembic -c apps/api/alembic.ini upgrade head && python apps/api/scripts/seed.py && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
