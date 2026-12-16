import test from 'node:test';
import assert from 'node:assert/strict';
import { groupWorkflowsIntoBooks } from '../src/lib/world/bookCategories';
import type { WorkflowBundle } from '../src/lib/workflows/teachingService';

function makeBundle(id: string, title: string, summary: string, eventId: string | null = null): WorkflowBundle {
  return {
    workflow: {
      id,
      slug: id,
      title,
      summary,
      event_id: eventId,
      status: 'published',
      published_at: '2026-12-10T00:00:00Z',
      created_at: '2026-12-10T00:00:00Z',
      updated_at: '2026-12-10T00:00:00Z',
      created_by: null,
    } as WorkflowBundle['workflow'],
    event: eventId
      ? { id: eventId, slug: eventId, title, starts_at: '2026-12-10T00:00:00Z', ends_at: null, previous_event_id: null }
      : null,
    steps: [],
    tasks: [],
  };
}

test('groupWorkflowsIntoBooks includes every workflow in All Categories and routes tracks cleanly', () => {
  const bundles = [
    makeBundle('wf-ai', 'Agentic Loops', 'Build tools with MCP', 'ev-ai'),
    makeBundle('wf-web', 'Astro Islands', 'Interactive components', 'ev-web'),
    makeBundle('wf-data', 'SQL Pipelines', 'Warehouse ETL design', null),
    makeBundle('wf-3d', 'Shader Studio', 'Stylized low-poly lighting', null),
  ];

  const eventsById = {
    'ev-ai': { category_track: 'Agentic AI & Automation' },
    'ev-web': { category_track: 'Web & App Development' },
  };

  const volumes = groupWorkflowsIntoBooks(bundles, eventsById);
  assert.equal(volumes.length, 5);

  const byId = new Map(volumes.map((v) => [v.id, v]));
  assert.equal(byId.get('all')?.workflows.length, 4);
  assert.deepEqual(
    byId.get('ai-agents')?.workflows.map((w) => w.workflow.id),
    ['wf-ai'],
  );
  assert.deepEqual(
    byId.get('web-app')?.workflows.map((w) => w.workflow.id),
    ['wf-web'],
  );
  assert.deepEqual(
    byId.get('data-cloud')?.workflows.map((w) => w.workflow.id),
    ['wf-data'],
  );
  assert.deepEqual(
    byId.get('spatial-systems')?.workflows.map((w) => w.workflow.id),
    ['wf-3d'],
  );
});
