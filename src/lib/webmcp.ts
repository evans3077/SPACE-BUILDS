export interface WebMcpTextContent {
  type: 'text';
  text: string;
}

export interface WebMcpToolResponse {
  content: WebMcpTextContent[];
  isError?: boolean;
}

export interface WebMcpJsonSchemaProperty {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description: string;
  enum?: string[];
}

export interface WebMcpToolInputSchema {
  type: 'object';
  properties: Record<string, WebMcpJsonSchemaProperty>;
  required?: string[];
  additionalProperties: boolean;
}

export interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: WebMcpToolInputSchema;
  annotations?: {
    readOnlyHint?: boolean;
  };
  execute: (args: Record<string, unknown>) => Promise<WebMcpToolResponse>;
}

export interface ModelContextLike {
  registerTool?: (tool: WebMcpToolDefinition) => void;
  unregisterTool?: (name: string) => void;
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

async function fetchJsonText(url: string): Promise<WebMcpToolResponse> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  const text = await res.text();
  if (!res.ok) {
    return {
      isError: true,
      content: [{ type: 'text', text: text || `Request failed with HTTP ${res.status}` }],
    };
  }
  return {
    content: [{ type: 'text', text }],
  };
}

export function getStorefrontWebMcpToolDefinitions(): WebMcpToolDefinition[] {
  return [
    {
      name: 'search_hardware_catalog',
      description:
        'Search and filter Space Builds hardware products by keyword, category slug, brand, active deals, stock status, and sort order.',
      inputSchema: {
        type: 'object',
        properties: {
          search: {
            type: 'string',
            description: 'Search query matching product name, SKU, brand, category, or technical spec.',
          },
          category: {
            type: 'string',
            description: 'Category slug (e.g. workstations-desktops, monitors-displays, gpus-storage-hardware).',
          },
          brand: {
            type: 'string',
            description: 'Manufacturer brand name or comma-separated list of brands (e.g. "Dell,Apple").',
          },
          deals: {
            type: 'boolean',
            description: 'When true, limit results to hardware currently on sale.',
          },
          inStock: {
            type: 'boolean',
            description: 'When true, limit results to items with stock > 0.',
          },
          sort: {
            type: 'string',
            description: 'Sort order for catalog results.',
            enum: ['featured', 'price-asc', 'price-desc', 'stock-desc'],
          },
          limit: {
            type: 'number',
            description: 'Maximum number of products to return (1 to 24).',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async (args) => {
        const params = new URLSearchParams();
        const search = asTrimmedString(args.search);
        const category = asTrimmedString(args.category);
        const brand = asTrimmedString(args.brand);
        const sort = asTrimmedString(args.sort);
        if (search) params.set('search', search);
        if (category) params.set('category', category);
        if (brand) params.set('brand', brand);
        if (args.deals === true) params.set('deals', 'true');
        if (args.inStock === true) params.set('inStock', 'true');
        if (sort) params.set('sort', sort);
        const limit =
          typeof args.limit === 'number' && Number.isFinite(args.limit)
            ? Math.max(1, Math.min(24, Math.floor(args.limit)))
            : 12;
        params.set('limit', String(limit));
        return fetchJsonText(`/api/catalog/products?${params.toString()}`);
      },
    },
    {
      name: 'inspect_custom_build',
      description:
        'Retrieve default slot hardware, category-locked swap pools, and tiered bundle discounts for a custom workstation or ecosystem build.',
      inputSchema: {
        type: 'object',
        properties: {
          slug: {
            type: 'string',
            description:
              'Build slug such as ai-workforce, developers-dream, home-office-setup, gamer-setup, graphic-designer, content-creator, or mobile-ecosystem.',
          },
        },
        required: ['slug'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async (args) => {
        const slug = asTrimmedString(args.slug) || 'ai-workforce';
        return fetchJsonText(`/api/builds/${encodeURIComponent(slug)}`);
      },
    },
    {
      name: 'track_customer_order',
      description:
        'Look up order fulfillment status, bench verification notes, and courier tracking milestones by order number.',
      inputSchema: {
        type: 'object',
        properties: {
          orderNumber: {
            type: 'string',
            description: 'Order number such as SB-2026-1042.',
          },
          email: {
            type: 'string',
            description: 'Optional customer email address to verify order ownership.',
          },
        },
        required: ['orderNumber'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async (args) => {
        const orderNumber = asTrimmedString(args.orderNumber);
        if (!orderNumber) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'orderNumber is required.' }],
          };
        }
        const email = asTrimmedString(args.email);
        const query = email ? `?email=${encodeURIComponent(email)}` : '';
        return fetchJsonText(`/api/orders/track/${encodeURIComponent(orderNumber)}${query}`);
      },
    },
  ];
}

let registeredOnDefaultNavigator = false;

export function registerStorefrontWebMcpTools(
  nav: unknown = typeof navigator !== 'undefined' ? navigator : undefined
): string[] {
  const modelContext = (nav as { modelContext?: ModelContextLike } | undefined)?.modelContext;
  if (!modelContext || typeof modelContext.registerTool !== 'function') {
    return [];
  }
  if (typeof navigator !== 'undefined' && nav === navigator && registeredOnDefaultNavigator) {
    return [];
  }

  const tools = getStorefrontWebMcpToolDefinitions();
  const registered: string[] = [];

  for (const tool of tools) {
    try {
      if (typeof modelContext.unregisterTool === 'function') {
        try {
          modelContext.unregisterTool(tool.name);
        } catch {
          // ignore if not registered yet
        }
      }
      modelContext.registerTool(tool);
      registered.push(tool.name);
    } catch {
      // skip duplicate/unsupported registration errors cleanly
    }
  }

  if (typeof navigator !== 'undefined' && nav === navigator && registered.length > 0) {
    registeredOnDefaultNavigator = true;
  }

  return registered;
}
