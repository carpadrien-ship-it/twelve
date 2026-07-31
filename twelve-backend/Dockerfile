FROM python:3.12-slim

WORKDIR /srv

# system deps for bcrypt/cryptography wheels are prebuilt; keep image lean
COPY twelve-extract /srv/twelve-extract
COPY twelve-backend/requirements.txt /srv/requirements.txt
RUN pip install --no-cache-dir -r /srv/requirements.txt \
    && pip install --no-cache-dir -e /srv/twelve-extract

COPY twelve-backend /srv/twelve-backend
WORKDIR /srv/twelve-backend

EXPOSE 8000
# Railway (and most PaaS) inject $PORT; honour it, fall back to 8000 locally.
# Shell form so ${PORT} is expanded at runtime.
CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
