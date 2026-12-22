FROM python:3.12-slim
RUN apt-get update && apt-get install --no-install-recommends -y ffmpeg && apt-get clean
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["gunicorn","-w","1","--timeout","210","--bind",":8080","worker:app"]
