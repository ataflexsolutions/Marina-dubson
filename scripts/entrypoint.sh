#!/bin/sh

echo "Running database migrations..."
if ! sh ./scripts/migrate.sh; then
  echo "ERROR: database migrations failed. The app will start, but pages that need the new tables will not work."
fi

echo "Starting application..."
exec node server.js
