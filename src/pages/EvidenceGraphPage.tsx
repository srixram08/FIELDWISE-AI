import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Background, Controls, Handle, Position, ReactFlow, type NodeProps } from '@xyflow/react';
import { ArrowLeft } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { StatusIndicator } from '../components/StatusIndicator.tsx';
import { useApp } from '../context/AppContext.tsx';
import type { DependencyGraphNodeData } from '../shared/types.ts';
import { buildEvidenceDependencyGraph } from '../shared/verificationEngine.ts';

function FieldNode({ data }: NodeProps) {
  const node = data as unknown as DependencyGraphNodeData;

  let surfaceClass = 'bg-white border-[#CFD4DC] text-[#14181D]';
  if (node.nodeType === 'requirement') {
    surfaceClass = 'bg-[#14181D] border-[#14181D] text-white';
  } else if (node.nodeType === 'challenge') {
    surfaceClass = 'bg-[#FFF7ED] border-[#EA580C] text-[#9A3412]';
  } else if (node.nodeType === 'contradiction') {
    surfaceClass = 'bg-red-50 border-red-500 text-red-900';
  } else if (node.nodeType === 'historical_evidence') {
    surfaceClass = 'bg-[#F6F7F8] border-dashed border-[#8C95A2] text-[#636C78]';
  } else if (node.nodeType === 'outcome') {
    surfaceClass =
      node.status === 'SUPPORTED'
        ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
        : node.status === 'CONTRADICTORY' || node.status === 'REQUIRES_EXPERT_REVIEW' || node.status === 'MISSING'
          ? 'bg-red-50 border-red-500 text-red-900'
          : 'bg-amber-50 border-amber-500 text-amber-900';
  }

  return (
    <div className={`w-[235px] rounded-md border px-3 py-2.5 shadow-xs ${surfaceClass}`}>
      <Handle type="target" position={Position.Left} className="!bg-[#636C78] !w-2 !h-2" />
      <div className="text-[10px] font-mono opacity-75 uppercase tracking-wide">
        {node.nodeType.replace(/_/g, ' ')}
      </div>
      <div className="text-xs font-semibold leading-snug mt-0.5 truncate">{node.title}</div>
      <div className="text-[11px] opacity-80 truncate mt-0.5">{node.subtitle}</div>
      <Handle type="source" position={Position.Right} className="!bg-[#636C78] !w-2 !h-2" />
    </div>
  );
}

const nodeTypes = { fieldNode: FieldNode };

export function EvidenceGraphPage() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const { tasks, getTaskPackById } = useApp();
  const [selectedNode, setSelectedNode] = useState<DependencyGraphNodeData | null>(null);

  const task = tasks.find((t) => t.id === taskId) || tasks[0];
  const pack = task ? getTaskPackById(task.taskPackId) : undefined;

  const graph = useMemo(() => {
    if (!task || !pack) return { nodes: [], edges: [] };
    return buildEvidenceDependencyGraph(task, pack);
  }, [task, pack]);

  if (!task || !pack) {
    return (
      <AppShell title="Evidence Dependency Graph" breadcrumb="FIELDWISE AI / Traceability">
        <div className="bg-white border border-[#E2E5E9] rounded-lg p-8 text-center text-sm text-[#636C78]">
          No inspection tasks available.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={`Evidence Graph — ${task.equipmentTag}`}
      breadcrumb={`${task.id} / Interactive Requirement-to-Evidence Traceability`}
      actions={
        <div className="flex items-center gap-2">
          <select
            aria-label="Select task"
            value={task.id}
            onChange={(e) => navigate(`/evidence-graph/${e.target.value}`)}
            className="px-2.5 py-2 text-xs bg-white border border-[#CFD4DC] rounded-md font-mono"
          >
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} ({t.equipmentTag})
              </option>
            ))}
          </select>
          <Link
            to={`/tasks/${task.id}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#14181D] rounded-md hover:bg-[#2F353D] whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Task</span>
          </Link>
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <StatusIndicator status={task.workflowStatus} />
          <span className="text-[#636C78]">·</span>
          <span className="font-mono text-[#636C78]">
            {graph.nodes.length} nodes · {graph.edges.length} edges
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#464E59]">
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#14181D] inline-block" /> Requirement</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-white border border-[#CFD4DC] inline-block" /> Active Evidence</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#F6F7F8] border border-dashed border-[#8C95A2] inline-block" /> Superseded</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#FFF7ED] border border-[#EA580C] inline-block" /> Challenge</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-red-50 border border-red-500 inline-block" /> Conflict</span>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-9 bg-white border border-[#E2E5E9] rounded-lg overflow-hidden h-[620px]">
          <ReactFlow
            nodes={graph.nodes}
            edges={graph.edges}
            nodeTypes={nodeTypes}
            fitView
            onNodeClick={(_evt, node) => setSelectedNode(node.data as unknown as DependencyGraphNodeData)}
          >
            <Background color="#E2E5E9" gap={20} />
            <Controls />
          </ReactFlow>
        </div>

        <div className="lg:col-span-3 bg-white border border-[#E2E5E9] rounded-lg p-5">
          <h2 className="text-xs font-semibold text-[#14181D] mb-3">Node Details</h2>
          {selectedNode ? (
            <div className="space-y-3 text-xs">
              <div>
                <div className="text-[11px] font-mono text-[#636C78] uppercase">
                  {selectedNode.nodeType.replace(/_/g, ' ')}
                </div>
                <div className="text-sm font-semibold text-[#14181D] mt-1">{selectedNode.title}</div>
              </div>
              <StatusIndicator status={selectedNode.status} compact />
              <div className="pt-2 border-t border-[#EEF0F2]">
                <div className="text-[#636C78] mb-1">Summary</div>
                <p className="text-[#2F353D] leading-relaxed">{selectedNode.subtitle}</p>
              </div>
              {selectedNode.detail && (
                <div className="pt-2 border-t border-[#EEF0F2]">
                  <div className="text-[#636C78] mb-1">Trace Detail</div>
                  <p className="text-[#464E59] leading-relaxed">{selectedNode.detail}</p>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#636C78] leading-relaxed">
              Click any requirement, voice record, photo, challenge, conflict, or outcome node on the graph to inspect
              its deterministic traceability link.
            </p>
          )}
        </div>
      </div>
    </AppShell>
  );
}
