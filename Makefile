.DEFAULT_GOAL := help

PROJECT ?= .local/my-project
PORT ?= 4317
EXAMPLE ?= stream-pipeline
AXI_PROJECT ?= .local/axi-memory
SIM ?= verilator
BOUNDARY ?= memory_system
NAME ?= Untitled design

.PHONY: help install build init new run check test

help:
	@printf '%s\n' \
	  'make new      Create a blank project (set PROJECT and NAME)' \
	  'make axi      Open the AXI master / CDC / RAM demo' \
	  'make sim      Run an AXI boundary test (requires nix develop .#sim)' \
	  'make sim-all  Run both simulators plus clock/reset/fault scenarios' \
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
	  node dist/cli.js init "$(PROJECT)" --from "examples/$(EXAMPLE)/design.json" "examples/$(EXAMPLE)/view.json"; \
	else \
	  printf 'Using existing project: %s\n' "$(PROJECT)"; \
	fi

run: init
	node dist/cli.js serve "$(PROJECT)" --port "$(PORT)"

new: build
	node dist/cli.js init "$(PROJECT)" --empty "$(NAME)"

check: install
	npm run check
	npm test

test: install
	npm test

.PHONY: axi axi-init sim sim-all

axi:
	$(MAKE) run PROJECT="$(AXI_PROJECT)" EXAMPLE=axi-memory

axi-init:
	$(MAKE) init PROJECT="$(AXI_PROJECT)" EXAMPLE=axi-memory

sim: axi-init
	node dist/cli.js simulate "$(AXI_PROJECT)" --backend "$(SIM)" --boundary "$(BOUNDARY)"

sim-all: axi-init
	node scripts/sim-regression.mjs "$(AXI_PROJECT)"
