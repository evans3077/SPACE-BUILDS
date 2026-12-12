import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getStorefrontWebMcpToolDefinitions,
  registerStorefrontWebMcpTools,
  type WebMcpToolDefinition,
} from './webmcp';

test('getStorefrontWebMcpToolDefinitions exposes valid strict JSON Schema definitions', () => {
  const defs = getStorefrontWebMcpToolDefinitions();
  const names = defs.map((d) => d.name);

  assert.deepEqual(names, [
    'search_hardware_catalog',
    'inspect_custom_build',
    'track_customer_order',
  ]);

  for (const def of defs) {
    assert.ok(def.description.length > 20, `${def.name} description should be descriptive`);
    assert.equal(def.inputSchema.type, 'object');
    assert.equal(def.inputSchema.additionalProperties, false);
    assert.equal(def.annotations?.readOnlyHint, true);

    for (const [propName, schema] of Object.entries(def.inputSchema.properties)) {
      assert.ok(schema.type, `${def.name}.${propName} must define a JSON Schema type`);
      assert.ok(
        schema.description && schema.description.length > 5,
        `${def.name}.${propName} must define a clear description`
      );
    }

    for (const reqKey of def.inputSchema.required || []) {
      assert.ok(
        reqKey in def.inputSchema.properties,
        `${def.name} required field ${reqKey} must exist in properties`
      );
    }
  }
});

test('registerStorefrontWebMcpTools handles absent and present modelContext gracefully', async () => {
  assert.deepEqual(registerStorefrontWebMcpTools(undefined), []);
  assert.deepEqual(registerStorefrontWebMcpTools({}), []);

  const unregistered: string[] = [];
  const registeredTools: WebMcpToolDefinition[] = [];

  const mockNav = {
    modelContext: {
      unregisterTool(name: string) {
        unregistered.push(name);
      },
      registerTool(tool: WebMcpToolDefinition) {
        registeredTools.push(tool);
      },
    },
  };

  const registeredNames = registerStorefrontWebMcpTools(mockNav);
  assert.deepEqual(registeredNames, [
    'search_hardware_catalog',
    'inspect_custom_build',
    'track_customer_order',
  ]);
  assert.deepEqual(unregistered, registeredNames);
  assert.equal(registeredTools.length, 3);

  const trackTool = registeredTools.find((t) => t.name === 'track_customer_order');
  assert.ok(trackTool);
  const missingOrderRes = await trackTool.execute({ orderNumber: '   ' });
  assert.equal(missingOrderRes.isError, true);
  assert.match(missingOrderRes.content[0]?.text || '', /required/i);
});
