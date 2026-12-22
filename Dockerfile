FROM python:3.12-slim-bookworm
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends gosu fonts-dejavu-core ca-certificates && rm -rf /var/lib/apt/lists/* \
    && useradd --uid 10001 --create-home lab && mkdir /data && chown lab:lab /data
COPY backend/requirements.txt backend/
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/ backend/
COPY frontend/public/hospital-logo.png frontend/public/
CMD ["sh","-ec","umask 077; chown lab:lab /data; chmod 700 /data; exec gosu lab python backend/railway_app.py"]
