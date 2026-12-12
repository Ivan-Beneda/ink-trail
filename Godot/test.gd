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
	print("Godot passed ", checks, " branches including gated choices and backtracking")
	quit()
