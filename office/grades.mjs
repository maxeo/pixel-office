// Il grado di un modello, da 1 a 4: quanto è capace, a colpo d'occhio. Si aggiorna solo qui. Un modello che non c'è non ha
// grado: meglio niente che un numero inventato.

/** Decisi da chi ha fatto la pagina: basta la parola nel nome, in qualunque versione e da qualunque fornitore. */
const FAMILIES = { fable: 4, opus: 3, sonnet: 2, haiku: 1, astra: 4, sol: 3, terra: 2, luna: 1 }
/**
 * Una stima al 28/12/2026, da https://artificialanalysis.ai/leaderboards/models: vale solo per quel modello in quella versione,
 * scritta col punto. Una versione nuova resta senza grado finché non la si aggiunge.
 */
const GUESSES = {
  'gemini-helium': 2,
  'gemini-4-hydrogen': 2,
  'gemini-4-argon': 2,
  'gemini-4-neon': 3,
  'gemini-4-carbon': 3,
  'kimi-k3.2-flash': 2,
  'kimi-k3.1-pro': 2,
  'minimax-m4': 2,
  'deepseek-v4-pro': 1,
  'minimax-m3.1-flash': 1,
  'minimax-m3': 1,
  'mimo-v2.6-pro': 1,
  'mimo-v2.6-flash': 1,
  'hy4.1-flash': 1,
  'nemotron-3.5-super-vl': 1,
  'nemotron-3.5-lightning': 1,
}
export const HIGHEST = 4

/** Un modello di altri rifatto col nome di una famiglia («qwen-…-fable») non è di quella famiglia. */
const OTHERS = /qwen|llama|gemma|gemini|glm|mistral|deepseek|kimi|minimax|nemotron/
/** Davanti può esserci chi lo offre; dietro solo quello che non cambia modello: gratis, veloce, data, sforzo. */
const BEFORE = '(?:^|[/:.])(?:databricks-|fw-|nvidia-|xiaomi-)?',
  AFTER = '(?:[-:](?:free|fast|\\d{4}|\\d{6}|\\d{8}|tiered|none|minimal|low|medium|high|xhigh|max|thinking))*$'
// il punto della versione cambia da un fornitore all'altro: 3.1, 3-1, 3_1, 3p1
const PATTERNS = Object.entries(GUESSES).map(([name, grade]) => [new RegExp(BEFORE + name.replace('.', '[.p_-]') + AFTER), grade])

/** { grade, guess } di un modello, o null se non si sa. */
export function gradeOf(model) {
  const id = (model ?? '').toLowerCase()
  if (!OTHERS.test(id))
    for (const word of id.split(/[^a-z0-9]+/)) if (Object.hasOwn(FAMILIES, word)) return { grade: FAMILIES[word], guess: false }
  const found = PATTERNS.find(([pattern]) => pattern.test(id))
  return found ? { grade: found[1], guess: true } : null
}
