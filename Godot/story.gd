extends RefCounted

# A small text-only reader for the JSON file produced by Ink Trail.
var chapters: Dictionary = {}
var title: String = ""
var first: String = ""
var history: Array[Dictionary] = []

var marker: Array[Dictionary] = []

# The web editor limits text in UTF-16 code units (HTML maxlength).
func valid_text(value: Variant, limit: int, optional: bool = false) -> bool:
	if not value is String or (not optional and value.strip_edges().is_empty()):
		return false
	if value.to_utf16_buffer().size() > limit * 2:
		return false
	for i in value.length():
		var code: int = value.unicode_at(i)
		if code < 32 and code not in [9,10,13]:
			return false
	return true

func load_story(file: String) -> bool:
	var input := FileAccess.open(file, FileAccess.READ)
	if input == null or input.get_length() > 1048576:
		return false
	return load_data(JSON.parse_string(input.get_as_text()))

func load_data(parsed: Variant) -> bool:
	if not parsed is Dictionary or not valid_text(parsed.get("title"), 80) or not parsed.get("nodes") is Array:
		return false
	if parsed.nodes.is_empty() or parsed.nodes.size() > 64:
		return false
	var found := {}
	var flags := {}
	var ids := RegEx.create_from_string("^s[1-9][0-9]{0,5}\\z")
	var names := RegEx.create_from_string("^[a-z][a-z0-9_]{0,19}\\z")
	for scene in parsed.nodes:
		if not scene is Dictionary or not scene.get("id") is String or found.has(scene.id) or ids.search(scene.id) == null:
			return false
		if not valid_text(scene.get("title"), 64) or not valid_text(scene.get("text"), 1800, true) or not scene.get("choices") is Array:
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
			if not found.has(option.to) or not valid_text(option.label, 96):
				return false
			for name in [option.require, option.give]:
				if name != "":
					flags[name] = true
					if names.search(name) == null or flags.size() > 8:
						return false
	marker.clear()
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

# A second edition must describe the very same state machine. The ID
# map permits any order of chapters, but option order drives route replay.
func matches(other: Variant) -> bool:
	if other == null or first != other.first or chapters.size() != other.chapters.size():
		return false
	for id in chapters.keys():
		if not other.chapters.has(id):
			return false
		var a: Dictionary = chapters[id]
		var b: Dictionary = other.chapters[id]
		if a.choices.size() != b.choices.size():
			return false
		if a.text.strip_edges().is_empty() != b.text.strip_edges().is_empty():
			return false
		for i in a.choices.size():
			for key in ["to", "give", "require"]:
				if a.choices[i][key] != b.choices[i][key]:
					return false
	return true

# Read text in either edition against the original inventory and history.
# Called only after matches(). No duplicated save or second replay is needed.
func choices_in(edition: Variant) -> Array[Dictionary]:
	var options: Array[Dictionary] = []
	var state: Dictionary = history.back()
	for option in edition.chapters[state.at].choices:
		if option.require == "" or state.flags.has(option.require):
			options.append(option)
	return options

func choices() -> Array[Dictionary]:
	return choices_in(self)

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

func rewind(index: int) -> bool:
	if index < 0 or index >= history.size():
		return false
	history.resize(index + 1)
	return true

func save_point() -> void:
	marker = history.duplicate(true)

func restore_point() -> bool:
	if marker.is_empty():
		return false
	history = marker.duplicate(true)
	return true

# Numbers in a test route refer to visible options, after inventory checks.
func replay(route: String) -> bool:
	var original := history.duplicate(true)
	restart()
	for number in route.split(","):
		if number.length() != 1 or not number.is_valid_int() or not advance(number.to_int()-1):
			history = original
			return false
	return true
