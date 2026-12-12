extends RefCounted

# A small text-only reader for the JSON file produced by Ink Trail.
var chapters: Dictionary = {}
var title: String = ""
var first: String = ""
var history: Array[Dictionary] = []

func load_story(file: String) -> bool:
	var input := FileAccess.open(file, FileAccess.READ)
	if input == null or input.get_length() > 1048576:
		return false
	var parsed: Variant = JSON.parse_string(input.get_as_text())
	if not parsed is Dictionary or not parsed.get("title") is String or not parsed.get("nodes") is Array:
		return false
	if parsed.nodes.is_empty() or parsed.nodes.size() > 64:
		return false
	var found := {}
	for scene in parsed.nodes:
		if not scene is Dictionary or not scene.get("id") is String or found.has(scene.id):
			return false
		if not scene.get("title") is String or not scene.get("text") is String or not scene.get("choices") is Array:
			return false
		if scene.choices.size() > 6:
			return false
		found[scene.id] = scene
	if not parsed.get("start") is String or not found.has(parsed.start):
		return false
	for scene in parsed.nodes:
		for option in scene.choices:
			if not option is Dictionary:
				return false
			for key in ["label", "to", "give", "require"]:
				if not option.get(key) is String:
					return false
			if not found.has(option.to):
				return false
	chapters = found
	title = parsed.title
	first = parsed.start
	restart()
	return true

func restart() -> void:
	history.clear()
	history.append({"at": first, "flags": {}})

func current() -> Dictionary:
	return chapters[history.back().at]

func choices() -> Array[Dictionary]:
	var options: Array[Dictionary] = []
	for option in current().choices:
		if option.require == "" or history.back().flags.has(option.require):
			options.append(option)
	return options

func advance(index: int) -> bool:
	var options := choices()
	if index < 0 or index >= options.size():
		return false
	var opt: Dictionary = options[index]
	var flags: Dictionary = history.back().flags.duplicate()
	if opt.give != "":
		flags[opt.give] = true
	history.append({"at": opt.to, "flags": flags})
	return true

func previous() -> void:
	if history.size() > 1:
		history.pop_back()
