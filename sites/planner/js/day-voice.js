// Your day in plain words, and read aloud. The words are short sentences made from the plan
// state on this device: each stop in order with its time and result, what does not work,
// how many things are not known, the journey to the next stop, and the toilet the visitor
// needs. Reading aloud uses only a voice installed on this device (a voice with
// localService), so the words are never sent to a speech service.

export class DayVoice {
  /**
   * The plan in plain words.
   *
   * :param state: The page's plan state (PlannerPage.getState()).
   * :return: The sentences, in order.
   */
  static words(state) {
    const lines = [`Your day out on ${state.dateText}.`];
    if (state.group?.people?.length) {
      const names = state.group.people.map(p => p.who);
      lines.push(`It is planned for ${names.length === 2 ? "both" : `all ${names.length}`} of you: ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}.`);
    }
    const venues = state.venues || [];
    const legs = Array.isArray(state.route?.legs) ? state.route.legs : [];
    const checked = venues.filter(v => v.overall);
    if (!checked.length) {
      lines.push("No venue has been checked for this day yet. Ask the sites first.");
      return lines;
    }
    checked.forEach((v, i) => {
      const when = v.time ? `At ${v.time}, ` : i === 0 ? "First, " : "Then, ";
      lines.push(`${when}${v.name}. ${v.overall}.`);
      const no = (v.checks || []).filter(c => c.verdict === "Doesn't work");
      for (const c of no.slice(0, 2)) {
        const who = (c.for || []).map(w => (w === "You" ? "you" : w));
        lines.push(`${c.label} does not work${who.length ? ` for ${who.join(" and ")}` : ""}. ${c.detail}`);
      }
      if (no.length > 2) {
        lines.push(`And ${no.length - 2} more ${no.length - 2 === 1 ? "thing does" : "things do"} not work.`);
      }
      const unknown = (v.checks || []).filter(c => c.verdict === "Not known").length;
      if (unknown) {
        lines.push(`${unknown} ${unknown === 1 ? "thing is" : "things are"} not known. Ask ${v.name} before you go.`);
      }
      const leg = legs.find(l => l.from === v.name);
      if (leg && i < checked.length - 1) {
        lines.push(`Getting to ${leg.to}: ${leg.verdict.toLowerCase()}. ${leg.detail}${leg.bus ? ` ${leg.bus}` : ""}`);
      }
    });
    const toilets = state.plannedTimes?.toilets;
    if (toilets) {
      // Where the toilet is and the longest time without one; each stop already said its nearest.
      lines.push(toilets.split(" Nearest to ")[0]);
    }
    return lines;
  }

  /**
   * The voice to read with: an English voice installed on this device, British first.
   *
   * :param synth: window.speechSynthesis, or null.
   * :return: A SpeechSynthesisVoice, or null when there is none on this device.
   */
  static localVoice(synth) {
    if (!synth || typeof synth.getVoices !== "function") {
      return null;
    }
    const voices = synth.getVoices().filter(v => v.localService && /^en/i.test(v.lang));
    return voices.find(v => /^en-GB/i.test(v.lang)) || voices[0] || null;
  }

  /**
   * Read the words aloud.
   *
   * :param synth: window.speechSynthesis.
   * :param voice: From localVoice().
   * :param lines: From words().
   * :param onEnd: Called when reading stops, finished or not.
   */
  static speak(synth, voice, lines, onEnd) {
    synth.cancel();
    lines.forEach((line, i) => {
      const utterance = new SpeechSynthesisUtterance(line);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = 0.95;
      if (i === lines.length - 1) {
        utterance.onend = onEnd;
        utterance.onerror = onEnd;
      }
      synth.speak(utterance);
    });
  }
}
