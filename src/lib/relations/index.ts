/**
 * The kinship engine.
 *
 * Pure and isomorphic: nothing under here imports from `components/`, `islands/`, `routes/`,
 * `lib/db`, or React, so the same code answers "what do these two people call each other"
 * inside a hydrated island, inside a Bun request handler, and inside a test with no DOM.
 * ARCHITECTURE.md §6.4 is the contract; this barrel is the only surface callers need.
 */

export type { Age } from './age';
export { ageOf, currentYear, describeAge } from './age';
export type { FamilySide, KinshipCategory } from './category';
export { categoryForSteps, familySide, KINSHIP_CATEGORIES, kinshipCategory } from './category';
export type { Adjacency, FamilyGraph, Step, StepKind } from './graph';
export { buildAdjacency, shortestRoute, stepsFor } from './graph';
export type { Kinship } from './kinship';
export { kinship } from './kinship';
export type { CousinBranch, Term } from './terms';
export { bySex, isElder, term } from './terms';
export type { ParentEdge, Person, Sex, SpouseEdge } from './types';
