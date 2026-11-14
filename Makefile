.DEFAULT_GOAL := help

PROJECT ?= .local/my-project
PORT ?= 4317

.PHONY: help install build init run check test

help:
	@printf '%s\n' \
	  'make run      Install dependencies, build, initialize if needed, and launch' \
	  'make build    Install dependencies and build the CLI and editor' \
	  'make init     Build and initialize PROJECT without overwriting it' \
	  'make check    Run type checking and tests (including a fresh build)' \
	  'make test     Run tests (including a fresh build)' \
	  'make install  Install locked dependencies when package files change' \
	  '' \
	  'Defaults: PROJECT=.local/my-project PORT=4317' \
	  'Example:  make run PROJECT=.local/other PORT=4318' \
	  'Nix:      nix develop --command make run'

install: node_modules/.rtlcanvas-deps

node_modules/.rtlcanvas-deps: package.json package-lock.json
	npm ci
	@touch "$@"

build: install
	npm run build

init: build
	@if [ ! -e "$(PROJECT)/project.json" ]; then \
	  node dist/cli.js init "$(PROJECT)"; \
	else \
	  printf 'Using existing project: %s\n' "$(PROJECT)"; \
	fi

run: init
	node dist/cli.js serve "$(PROJECT)" --port "$(PORT)"

check: install
	npm run check
	npm test

test: install
	npm test
