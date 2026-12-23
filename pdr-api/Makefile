# Builds the TypeScript (fee register) Lambdas. Needs `yarn install` first. The JavaScript handlers need no build step.
ESBUILD = yarn --silent esbuild --bundle --platform=node --target=node22 --format=cjs --external:@aws-sdk/* --external:pg-native

build-FeeDBMigrate:
	$(ESBUILD) handlers/dbMigrate/index.ts --outfile="$(ARTIFACTS_DIR)/index.js"
	cp -r lib/migrations "$(ARTIFACTS_DIR)/migrations"

build-HelloGet:
	$(ESBUILD) handlers/hello/GET/index.ts --outfile="$(ARTIFACTS_DIR)/index.js"

build-HelloPost:
	$(ESBUILD) handlers/hello/POST/index.ts --outfile="$(ARTIFACTS_DIR)/index.js"
