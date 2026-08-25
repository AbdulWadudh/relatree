# Relatree 🧬 
*The viral, mobile-first family graph.*

Relatree is a high-performance, mobile-first web application designed to map complex family relationships. Moving away from static, legacy genealogy charts, Relatree provides a dynamic, ego-centric graph visualization where the entire family tree recalculates its perspective based on the actively selected user.

It features a robust viral onboarding loop, a sketch-to-tree Multimodal AI pipeline, and an integrated Graph-RAG assistant to navigate messy human genetics.

## 🚀 Core Features

- **Ego-Centric Canvas Engine:** Built on `React Flow`, the graph dynamically lazy-loads 1-2 levels at a time. Every node and relationship path recalculates its nomenclature (e.g., "Maternal Second Cousin") based on the active anchor person.
- **Multimodal Sketch-to-Tree:** Users can upload photos of hand-drawn family trees. The vision pipeline parses entities, relationships, and dates into a staging "Draft" state, diffs it against the existing graph, and requests user confirmation before committing.
- **Graph-RAG AI Assistant:** An integrated conversational agent that can traverse the complex database schema to answer queries like *"How is Farooq related to my paternal grandfather?"* and propose automated graph edits.
- **Viral Branching:** Users generate unique, secure share links. Invited family members can seamlessly onboard, select their anchor node, and branch off to build their own side of the tree without overwriting private data.
- **Micro-Interaction UI:** Powered by `Motion.dev` and `shadcn/ui`, featuring sliding panels, dynamic hover-path tooltips, and fluid node focusing.

## 🛠️ Tech Stack & Constraints

This repository enforces strict, zero-bloat tooling constraints:

- **Runtime & Backend:** `Bun` + `HonoX` (No Node.js APIs or tooling permitted).
- **Database:** `EdgeDB` (Graph-relational data modeling handling complex, bi-directional links natively).
- **Frontend Islands:** `React` injected into HonoX SSR views.
- **Styling:** `Tailwind CSS` (Strict canonical utility classes only).
- **Linter:** `Biome` (Zero ESLint/Prettier).

## 📂 Architecture & Documentation

Please refer to the following internal documents before contributing:
- [`ARCHITECTURE.md`](./ARCHITECTURE.md): Core system design, SSR vs Client Island boundaries, and AI pipelines.
- [`CLAUDE.md`](./CLAUDE.md): AI Agent directives, toolchain rules, and file size limits.
- [`TRD.md`](./TRD.md): Technical Requirements Document detailing APIs, EdgeQL queries, and Vision staging.
- [`SCHEMA.md`](./SCHEMA.md): Complete EdgeDB ESDL reference and access control policies.

## 🏁 Getting Started

```bash
# 1. Install dependencies via Bun
bun install

# 2. Initialize EdgeDB and apply schema
edgedb project init
edgedb migrate

# 3. Start the HonoX dev server
bun run dev