# The recipe for Bukë's container: the React app and the Python server, in one package that runs the same everywhere.
# GitHub builds it (Docker does not run on the development PC), and AWS runs it.

# Step 1: build the React app into plain files (HTML, JavaScript, CSS). Node is only needed for this.
FROM node:26-slim AS app
WORKDIR /app
# The package list first, on its own: Docker reuses this layer until the list changes, so builds stay quick.
COPY app/package.json app/package-lock.json ./
RUN npm ci
COPY app/ ./
RUN npm run build

# Step 2: the Python server. Only this stage ends up in the container; Node and its packages are left behind.
FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /bin/uv
# Prepare Python files ahead of time, copy packages rather than link them, and use the Python from the image.
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /backend
COPY backend/pyproject.toml backend/uv.lock ./
# Exactly the versions in uv.lock, without the test tools.
RUN uv sync --locked --no-dev --no-install-project
COPY backend/app ./app
COPY --from=app /app/dist ./static

ENV APP_DIR=/backend/static PATH="/backend/.venv/bin:$PATH"
# Run as an ordinary user, not the all-powerful root, so a bug in the server can do less.
RUN useradd --system buke
USER buke
EXPOSE 8000
# AWS's load balancer sits in front and passes on the visitor's address and https in headers; trust them.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
