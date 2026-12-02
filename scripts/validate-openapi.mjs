import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

const openapiPath = path.resolve(process.cwd(), "docs/openapi.yaml");
const cataloguePath = path.resolve(process.cwd(), "docs/API_ENDPOINT_CATALOGUE.md");

const spec = yaml.load(fs.readFileSync(openapiPath, "utf8"));
if (!spec || typeof spec !== "object" || spec.openapi !== "3.1.0") {
  console.error("Invalid OpenAPI spec: expected openapi: 3.1.0");
  process.exit(1);
}

const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete"]);
const specOps = new Set();

for (const [routePath, pathItem] of Object.entries(spec.paths ?? {})) {
  for (const method of Object.keys(pathItem ?? {})) {
    if (HTTP_METHODS.has(method)) {
      specOps.add(`${method.toUpperCase()} /api/v1${routePath}`);
    }
  }
}

const catalogue = fs.readFileSync(cataloguePath, "utf8");
const catalogueOps = new Set();
const regex = /`(GET|POST|PUT|PATCH|DELETE) (\/api\/v1[^`]+)`/g;
for (const match of catalogue.matchAll(regex)) {
  catalogueOps.add(`${match[1]} ${match[2]}`);
}

const missingInCatalogue = [...specOps].filter((op) => !catalogueOps.has(op));
const missingInSpec = [...catalogueOps].filter((op) => !specOps.has(op));

if (missingInCatalogue.length > 0 || missingInSpec.length > 0) {
  console.error("OpenAPI <-> Catalogue mismatch!", { missingInCatalogue, missingInSpec });
  process.exit(1);
}

console.log(
  `OpenAPI 3.1.0 valid: ${Object.keys(spec.paths).length} paths, ${specOps.size} operations matched.`
);
