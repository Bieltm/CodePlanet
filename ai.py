import json
import logging
import os
import urllib.request
import urllib.error

log = logging.getLogger("codeplanet.ai")

FALLBACK_HINTS = {
    "WRONG_ORDER": (
        "Revisa l'ordre lògic: algunes accions necessiten que una altra s'hagi completat abans.",
        "Possible confusió en les precondicions de la seqüència.",
    ),
    "INDEX_OUT_OF_BOUNDS": (
        "Fixa't en l'últim valor que pren l'índex i compara'l amb la longitud de la llista.",
        "Error de límit (off-by-one) en la condició del bucle.",
    ),
    "INFINITE_LOOP": (
        "Comprova si la variable de control canvia realment a cada volta del bucle.",
        "Manca d'actualització de la variable d'iteració o condició sempre certa.",
    ),
    "INCOMPLETE_TRAVERSAL": (
        "Sembla que queden elements sense processar. Revisa de quant en quant avança l'índex o on s'atura.",
        "Increment massa gran o límit del bucle massa curt.",
    ),
    "WRONG_CONDITION": (
        "Torna a mirar quin tipus de recurs ha d'anar a cada lloc dins del condicional.",
        "Condició de classificació invertida o incorrecta.",
    ),
    "INVALID_PARAMETER": (
        "Fixa't en els valors que accepta cada funció i en què represents el paràmetre.",
        "Paràmetre inexistent o fora del rang permès.",
    ),
    "INVALID_BUILDING": (
        "Comprova els noms d'edifici disponibles abans de connectar-los al reactor.",
        "Edifici inexistent a connectar().",
    ),
    "MISSING_CONNECTION": (
        "Quina acció ha de passar abans d'activar el reactor? Fixa't en l'ordre de les funcions.",
        "S'activa el reactor sense connectar tots els edificis.",
    ),
    "INSUFFICIENT_ENERGY": (
        "Compara la càrrega de la bateria amb l'energia que demana el cas abans d'activar.",
        "Quantitat generada insuficient per a la necessitat energètica.",
    ),
    "OVERHEAT": (
        "Observa com afecta cada generació a la temperatura: hi ha alguna funció que la redueixi?",
        "Límit de temperatura superat; falta refredar o un ordre diferent.",
    ),
    "MISSING_ACTIVATION": (
        "El programa acaba, però el reactor no s'ha posat en marxa. Quina funció falta?",
        "Falta la crida final a activar_reactor().",
    ),
    "INVALID_LIGHT": (
        "Les llums disponibles són roja, verda i blava. Comprova el paràmetre que has triat.",
        "Llum inexistent a encendre() o apagar().",
    ),
    "WRONG_LIGHTS": (
        "Compara la llista de l'objectiu amb les llums que queden enceses al final de la traça.",
        "Conjunt de llums final diferent de l'objectiu del cas.",
    ),
}


def generate_hint(mission_title, concept, selected_options, previous_errors,
                  current_error=None, student_question=None):
    api_key = os.environ.get("AI_API_KEY")
    api_url = os.environ.get("AI_API_URL", "https://api.openai.com/v1/chat/completions")
    model = os.environ.get("AI_MODEL", "gpt-4o-mini")

    fallback_hint, fallback_hyp = FALLBACK_HINTS.get(
        current_error,
        (
            "Observa pas a pas com canvien les variables en la traça per detectar on es desvia el programa.",
            "Error conceptual general en la configuració de la missió.",
        ),
    )

    if not api_key:
        return {"hint": fallback_hint, "hypothesis": fallback_hyp, "source": "fallback", "reason": "no_api_key"}

    system_prompt = (
        "Ets un tutor de programació per a un videojoc educatiu (CodePlanet). "
        "Respon SEMPRE en català i en format JSON estricte amb dues claus: "
        "'hint' (una pista breu d'1 o 2 frases, en forma de pregunta o observació, per guiar l'alumne "
        "SENSE donar mai el codi, la solució ni els valors correctes; si l'alumne fa una pregunta, "
        "respon-la només amb orientació) "
        "i 'hypothesis' (una frase breu per al professor sobre quin error conceptual té l'alumne)."
    )

    user_context = {
        "mission": mission_title,
        "concept": concept,
        "selected_options": selected_options,
        "current_error": current_error,
        "previous_errors_history": previous_errors,
        "student_question": student_question,
    }

    payload = {
        "model": model,
        "temperature": 0.4,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(user_context, ensure_ascii=False)},
        ],
    }

    req = urllib.request.Request(
        api_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            content = json.loads(data["choices"][0]["message"]["content"])
            return {
                "hint": str(content.get("hint") or fallback_hint),
                "hypothesis": str(content.get("hypothesis") or fallback_hyp),
                "source": "ai",
            }
    except urllib.error.HTTPError as exc:
        reason = f"http_{exc.code}"
    except (urllib.error.URLError, KeyError, IndexError, TypeError,
            ValueError, TimeoutError, OSError) as exc:
        reason = type(exc).__name__
    log.warning("IA no disponible (%s); s'usa la pista local", reason)
    return {"hint": fallback_hint, "hypothesis": fallback_hyp,
            "source": "fallback", "reason": reason}