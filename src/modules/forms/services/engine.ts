/**
 * Moteur de formulaires : déplacé dans `src/lib/form-engine` (spec 103) pour être partagé avec le
 * formulaire de candidature sans dépendance entre modules. Ré-exporté ici pour les services du
 * module.
 */
export { parseAnswers, displayValue } from "@/lib/form-engine/engine";
export type { EngineQuestion, EngineChoice, EngineLevel, EngineContext, ParsedAnswers, AnswerValue } from "@/lib/form-engine/engine";
