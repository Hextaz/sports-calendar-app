FROM postgres:latest

ENV POSTGRES_USER=your_username
ENV POSTGRES_PASSWORD=your_password
ENV POSTGRES_DB=sports_calendar

COPY init/schema.sql /docker-entrypoint-initdb.d/