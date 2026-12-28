extends SceneTree
const Story = preload("res://story.gd")
func _initialize() -> void:
	var checks := 0
	for lang in ["en","sk"]:
		var book = Story.new()
		assert(book.load_story("res://story-" + lang + ".json"))
		assert(book.choices().size() == 2)
		assert(not book.advance(9))
		for pair in [[[0,0,0],"s5"],[[1,0,0],"s6"],[[1,0,1],"s7"]]:
			book.restart()
			for i in pair[0]:
				assert(book.advance(i))
			assert(book.current().id == pair[1])
			assert(book.choices().is_empty())
			book.previous()
			assert(book.current().id == "s4")
			assert(book.choices().size() == 2)
			book.previous()
			assert(book.history.back().flags.is_empty())
			checks += 1
		assert(book.replay("2,1,1"))
		assert(book.current().id == "s6")
		assert(book.history.back().flags.has("light"))
		book.save_point()
		assert(book.rewind(0))
		assert(not book.rewind(-1))
		assert(book.history.back().flags.is_empty())
		assert(book.replay("1,1,1"))
		assert(book.current().id == "s5")
		assert(book.history.back().flags.has("token"))
		for invalid in ["2,1,3", "7", "0", "1,", "1,,2", "2,1,x", "1,1,1,1"]:
			assert(not book.replay(invalid))
			assert(book.current().id == "s5")
		assert(book.restore_point())
		assert(book.current().id == "s6")
		assert(not book.history.back().flags.has("token"))
		assert(book.history.back().flags.has("light"))
		assert(book.replay("2,1,2"))
		assert(book.current().id == "s7")
		var sample: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://story-en.json"))
		for key in ["s0", "s1\n", "s1234567", "wrong", "s3"]:
			sample.nodes[0].id = key
			assert(not book.load_data(sample))
		sample.nodes[0].id = "s1"
		for flag in ["trailing\n", "Z", "x-", "a".repeat(21)]:
			sample.nodes[0].choices[0].give = flag
			assert(not book.load_data(sample))
		sample.nodes[0].choices[0].give = "ok_1"
		assert(book.load_data(sample))
		assert(not book.restore_point())
		sample.title = " ".repeat(20)
		assert(not book.load_data(sample))
		sample.title = "x".repeat(79) + "🌊"
		assert(not book.load_data(sample))
		sample.title = "x".repeat(78) + "🌊"
		assert(book.load_data(sample))
		var counter := 0
		for node in sample.nodes:
			for choice in node.choices:
				choice.give = "n" + str(counter)
				counter += 1
		assert(not book.load_data(sample))
		var twin = Story.new()
		var second := "en" if lang == "sk" else "sk"
		assert(book.load_story("res://story-" + lang + ".json"))
		assert(twin.load_story("res://story-" + second + ".json"))
		assert(book.matches(twin))
		assert(book.replay("2,1"))
		assert(book.choices_in(twin).size() == 2)
		assert(book.choices_in(twin)[0].to == "s6")
		assert(book.load_story("res://story-signal-" + lang + ".json"))
		assert(not book.matches(twin))
		assert(twin.load_story("res://story-signal-" + second + ".json"))
		assert(twin.matches(book))
		for pair in [["1,1,3,1","s33"],["1,1,3,2","s34"],["1,1,3,3","s35"],["3,1,3,1","s36"],["1,1,1,2,1","s37"]]:
			assert(book.replay(pair[0]))
			assert(book.current().id == pair[1])
			assert(book.choices().is_empty() and book.choices_in(twin).is_empty())
			book.save_point()
			book.previous()
			assert(book.choices_in(twin).size() == book.choices().size())
			assert(book.restore_point() and book.current().id == pair[1])
			checks += 1
		var copy: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://story-signal-en.json"))
		copy.nodes.reverse()
		assert(twin.load_data(copy) and book.matches(twin))
		for key in ["to","give","require"]:
			var incompatible: Dictionary = copy.duplicate(true)
			incompatible.nodes.back().choices[0][key] = "s25" if key == "to" else "light"
			assert(twin.load_data(incompatible) and not book.matches(twin))
		copy.nodes.back().choices.reverse()
		assert(twin.load_data(copy) and not book.matches(twin))
	print("Godot passed ", checks, " branches including gated choices and backtracking")
	quit()
