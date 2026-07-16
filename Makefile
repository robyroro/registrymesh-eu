SHELL := /bin/sh

.PHONY: setup dev seed test test-e2e lint format screenshots docs reset

setup:
	cp .env.example .env 2>/dev/null || true
	pnpm install
	python -m pip install -r apps/api/requirements-dev.txt

dev:
	docker compose up --build

seed:
	python apps/api/scripts/seed.py

test:
	python -m pytest apps/api/tests packages/entity-resolution/tests
	pnpm test

test-e2e:
	pnpm test:e2e

lint:
	python -m ruff check apps/api packages/entity-resolution
	pnpm lint

format:
	python -m ruff format apps/api packages/entity-resolution
	pnpm format

screenshots:
	pnpm screenshots

docs:
	python scripts/validate_docs.py

reset:
	python apps/api/scripts/reset.py
	python apps/api/scripts/seed.py
