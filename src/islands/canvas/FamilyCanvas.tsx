import {
  Background,
  ConnectionMode,
  Controls,
  type OnReconnect,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CanvasControls } from '@/components/canvas/CanvasControls';
import { ConnectionMenu } from '@/components/canvas/ConnectionMenu';
import { EDGE_TYPES } from '@/components/canvas/edges';
import { PersonNode } from '@/components/canvas/PersonNode';
import { RejectionNotice } from '@/components/canvas/RejectionNotice';
import { CARD_SIZE, type CanvasSeed } from '@/components/canvas/types';
import { PersonEditor } from './PersonEditor';
import { useCanvasModel } from './use-canvas-model';
import { useConnectionDraft } from './use-connection-draft';
import { useGraphEditing } from './use-graph-editing';
import { useNodeArrangement } from './use-node-arrangement';
import { usePaletteOverrides } from './use-palette-overrides';

/**
 * The tree canvas. A mount-and-wire shell: the model comes from `useCanvasModel`, the edit rules from
 * `useGraphEditing` over `lib/canvas/graph-edit.ts`, layout from `lib/layout/generational.ts`, paths
 * from `lib/canvas/junction-path.ts`, and colours from custom properties the server declared.
 *
 * Rendered only after mount. React Flow measures the DOM to place its viewport, so there is nothing
 * useful for it to produce on the server; the placeholder keeps the server pass and the first client
 * pass identical instead of leaving a hydration mismatch to be found in a console.
 *
 * ## One gesture, one meaning
 *
 * Tapping a card opens that person's editor, anchored to the card. There is no edit mode: the
 * previous version had a toggle, and a tap meant "re-read the tree from here" on one side of it and
 * "select for editing" on the other. Two meanings for one gesture behind a switch is worse than one
 * meaning — re-reading is now a button inside the editor, where it is labelled.
 *
 * Dragging from a card's anchor draws a relation. Dropped on another card it connects the two;
 * dropped on empty space it offers to create somebody there — see `useConnectionDraft`.
 */

/*
 * Module scope, both of them. React Flow identifies node and edge types by component reference, so
 * a fresh object on each render re-instantiates every node and edge on the canvas.
 */
const NODE_TYPES = { person: PersonNode };

/**
 * Generous, because the anchor is one nub on a card's edge and hitting it exactly with a thumb is not
 * reasonable. React Flow snaps to any handle within this radius, so dropping anywhere on a card
 * connects to it.
 */
const CONNECTION_RADIUS = 70;

interface FamilyCanvasProps {
  readonly seed: CanvasSeed;
}

export default function FamilyCanvas({ seed }: FamilyCanvasProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const editor = useGraphEditing(seed);
  const palette = usePaletteOverrides();
  const [openPersonId, setOpenPersonId] = useState<string | null>(null);
  /*
   * A gesture the graph cannot express — a sibling for somebody with no recorded parents. Separate
   * from `editor.rejection`, which reports a rule the *mutation* layer refused; this one is refused
   * before any mutation is attempted.
   */
  const [refusal, setRefusal] = useState<string | null>(null);
  const [focusId, setFocusId] = useState(seed.focusId);

  /*
   * The focused person belongs in the URL: it is the one piece of canvas state worth sharing, and
   * ARCHITECTURE.md §5.1 already specifies `?focus=`. The server reads it, so a shared link opens on
   * the right person; `replaceState` keeps the address bar honest without pushing an entry for every
   * tap, which would turn Back into an undo history nobody asked for.
   */
  const readFrom = useCallback((id: string) => {
    setFocusId(id);
    setOpenPersonId(null);
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('focus', id);
    window.history.replaceState(window.history.state, '', url);
  }, []);

  const model = useCanvasModel(editor.seed, focusId, setOpenPersonId);
  const arrangement = useNodeArrangement(model.nodes);

  /*
   * The canvas wrapper, to turn a drop's client coordinates into ones the menu is positioned with.
   * Measured at drop time: the wrapper moves on resize, and a stale rectangle puts the menu somewhere
   * the user did not point.
   */
  const wrapper = useRef<HTMLDivElement | null>(null);

  const draft = useConnectionDraft({
    onLink: editor.connect,
    onCreatePerson: () => editor.createPerson('Unnamed', seed.referenceYear - 30),
    onPlace: (id, position) =>
      // Centred on the drop, because a card is positioned by its top-left corner.
      arrangement.place(id, {
        x: position.x - CARD_SIZE.width / 2,
        y: position.y - CARD_SIZE.height / 2,
      }),
    onOpenPerson: setOpenPersonId,
    parentsOf: (id) =>
      editor.seed.relations
        .filter((relation) => relation.kind.startsWith('parentage:') && relation.target === id)
        .map((relation) => relation.source),
    nameOf: (id) =>
      editor.seed.people.find((person) => person.id === id)?.name ?? 'this person',
    onRefuse: setRefusal,
  });

  const onReconnect: OnReconnect = useCallback(
    (oldEdge, connection) => {
      /*
       * Which end moved is not reported, so it is inferred: whichever endpoint differs from the
       * edge's own is the one that was dragged. If both changed, the source is treated as the moved
       * end, which is arbitrary but consistent.
       */
      if (connection.source !== oldEdge.source) {
        editor.reconnect(oldEdge.id, 'source', connection.source);
        return;
      }
      if (connection.target !== oldEdge.target) {
        editor.reconnect(oldEdge.id, 'target', connection.target);
      }
    },
    [editor],
  );

  const openPerson = editor.seed.people.find((person) => person.id === openPersonId);
  const drawFrom = editor.seed.people.find((person) => person.id === draft.pending?.fromId);

  if (!mounted) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-muted-foreground text-sm">Loading the canvas…</p>
      </div>
    );
  }

  return (
    <div data-canvas-surface={true} ref={wrapper} className="relative h-full w-full">
      <ReactFlowProvider>
        <ReactFlow
          nodes={[...arrangement.nodes]}
          edges={[...model.edges]}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          /*
           * Loose is what makes one handle serve as both source and target: under Strict,
           * `getEdgePosition` looks a target up only in `handleBounds.target`, so a node with a
           * single source handle resolves no target and the edge does not render at all. See
           * `PersonNode` — a rendering requirement, not a connection one.
           */
          connectionMode={ConnectionMode.Loose}
          /*
           * A drop that landed on a card. It uses the kind and direction the drop menu holds, so the
           * two ways of drawing a line cannot disagree about what a line means.
           */
          onConnect={(connection) => {
            if (connection.source === null || connection.target === null) return;
            draft.linkDirect(connection.source, connection.target);
          }}
          /*
           * A drop that landed on nothing. The gesture used to be discarded, which threw away the
           * most direct way to extend a tree: the pointer has already said where the person goes.
           */
          onConnectEnd={(event, state) =>
            draft.begin(event, state, wrapper.current?.getBoundingClientRect() ?? null)
          }
          onReconnect={onReconnect}
          onEdgesDelete={(deleted) => {
            for (const edge of deleted) editor.deleteRelation(edge.id);
          }}
          onNodesDelete={(deleted) => {
            for (const node of deleted) editor.deletePerson(node.id);
            setOpenPersonId(null);
          }}
          /*
           * Clicking the canvas closes whatever is open. Without it the only way out was the Done
           * button, which is not where anyone looks: dismissing an overlay by clicking away from it
           * is the behaviour every popover on the web has, and its absence reads as a stuck panel.
           */
          onPaneClick={() => {
            setOpenPersonId(null);
            setRefusal(null);
            draft.cancel();
          }}
          connectionRadius={CONNECTION_RADIUS}
          fitView={true}
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.15}
          maxZoom={1.8}
          /*
           * Draggable. The layout is the opening arrangement, not a cage — it cannot know that two
           * branches belong side by side, and the person reading the tree can. Every edge follows the
           * card live, because a path is four points of arithmetic over the two nodes it joins;
           * nothing is deferred to drag stop, so the line under the pointer is the line left behind
           * when the pointer lifts.
           */
          nodesDraggable={true}
          /*
           * A few pixels of slop before a press becomes a drag. This is what lets one gesture on the
           * card mean two things safely: move under the finger, or open the editor if the finger did
           * not travel. Without it every tap on a draggable card registered as a zero-length drag and
           * the editor never opened.
           */
          nodeDragThreshold={4}
          onNodesChange={arrangement.onNodesChange}
          /*
           * Selection stays off. The focal person and the open editor are both state this component
           * owns, and a React Flow selection would be wiped every time the focus changed and every
           * node object was rebuilt — the two fought each other when tried.
           */
          elementsSelectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          proOptions={{ hideAttribution: false }}
        >
          <Background gap={22} size={1} color="var(--border)" />
          <Controls showInteractive={false} />

          {openPerson === undefined ? null : (
            <PersonEditor
              person={openPerson}
              seed={editor.seed}
              isFocus={openPerson.id === focusId}
              editor={editor}
              palette={palette}
              onReadFrom={readFrom}
              onClose={() => setOpenPersonId(null)}
            />
          )}

          <CanvasControls
            onAddPerson={() => {
              const id = editor.createPerson('Unnamed', seed.referenceYear - 30);
              if (id !== null) setOpenPersonId(id);
            }}
            canUndo={editor.canUndo}
            onUndo={editor.undo}
            isDirty={editor.isDirty}
          />

          {editor.rejection !== null ? (
            <RejectionNotice message={editor.rejection} onDismiss={editor.dismissRejection} />
          ) : refusal === null ? null : (
            <RejectionNotice message={refusal} onDismiss={() => setRefusal(null)} />
          )}
        </ReactFlow>
      </ReactFlowProvider>

      {draft.pending === null || drawFrom === undefined ? null : (
        <ConnectionMenu
          at={draft.pending.at}
          fromName={drawFrom.name}
          role={draft.role}
          onRoleChange={draft.setRole}
          kind={draft.kind}
          onKindChange={draft.setKind}
          candidates={editor.seed.people.filter((person) => person.id !== drawFrom.id)}
          onCreate={draft.createAndLink}
          onConnect={draft.linkExisting}
          onClose={draft.cancel}
        />
      )}
    </div>
  );
}
