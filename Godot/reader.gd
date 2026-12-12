extends Control

const Story = preload("res://story.gd")
var book = Story.new()
var sk := false
var scroll := ScrollContainer.new()
var page := VBoxContainer.new()
var clock := 0.0
var captured := false
var toolbar := HBoxContainer.new()
var file_dialog := FileDialog.new()
var error_dialog := AcceptDialog.new()

func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	sk = args.has("--sk")
	var path := "res://story-sk.json" if sk else "res://story-en.json"
	for arg in args:
		if arg.begins_with("--story="):
			path = arg.trim_prefix("--story=")
	add_child(toolbar)
	toolbar.position = Vector2(32,5)
	add_child(error_dialog)
	file_dialog.file_mode = FileDialog.FILE_MODE_OPEN_FILE
	file_dialog.access = FileDialog.ACCESS_FILESYSTEM
	file_dialog.filters = PackedStringArray(["*.json ; Ink Trail"])
	file_dialog.file_selected.connect(open_book)
	add_child(file_dialog)
	get_window().files_dropped.connect(drop_files)
	add_child(scroll)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.add_child(page)
	page.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	page.add_theme_constant_override("separation", 13)
	resized.connect(place)
	place()
	if not open_book(path):
		if args.has("--check"):
			get_tree().quit(1)
			return
		open_book("res://story-en.json")
	if args.has("--check"):
		await get_tree().process_frame
		if page.get_child_count() < 4:
			get_tree().quit(2)
			return
		print("Reader ready: ", book.title, " / ", book.current().title)
		if args.has("--sample-test"):
			for idx in [1,0,0]:
				if not book.advance(idx):
					get_tree().quit(3)
					return
			if book.current().id != "s6":
				get_tree().quit(4)
				return
			print("Reached ending s6")
		get_tree().quit()

func open_book(path: String) -> bool:
	if path.get_extension().to_lower() != "json" or not book.load_story(path):
		error_dialog.dialog_text = "Neplatný súbor Ink Trail." if sk else "Invalid Ink Trail file."
		error_dialog.popup_centered()
		return false
	refresh()
	return true

func switch_language() -> void:
	sk = not sk
	open_book("res://story-sk.json" if sk else "res://story-en.json")

func drop_files(files: PackedStringArray) -> void:
	if files.size() == 1:
		open_book(files[0])

func place() -> void:
	var margin := minf(70.0, size.x * 0.06)
	var width := minf(520.0, size.x - margin * 2.0)
	toolbar.position.x = margin
	scroll.position = Vector2(margin, 85.0)
	scroll.size = Vector2(width, size.y - 115.0)
	page.custom_minimum_size.x = width - 18.0

func words(content: String, height: int, tint: Color) -> Label:
	var label := Label.new()
	label.text = content
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	label.add_theme_font_size_override("font_size", height)
	label.add_theme_constant_override("line_spacing", 6)
	label.add_theme_color_override("font_color", tint)
	return label

func button(content: String, action: Callable, subtle: bool = false) -> Button:
	var btn := Button.new()
	btn.text = content
	btn.alignment = HORIZONTAL_ALIGNMENT_LEFT
	btn.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	btn.add_theme_font_size_override("font_size", 17 if subtle else 21)
	for key in ["normal", "hover", "pressed", "focus"]:
		var panel := StyleBoxFlat.new()
		panel.bg_color = Color("#264150") if key == "normal" else Color("#385769")
		if subtle and key == "normal":
			panel.bg_color = Color(0,0,0,0)
		panel.set_content_margin_all(13)
		panel.set_corner_radius_all(4)
		btn.add_theme_stylebox_override(key, panel)
	btn.add_theme_color_override("font_color", Color("#efcb8f") if subtle else Color("#fff6e2"))
	btn.pressed.connect(action)
	return btn

func refresh() -> void:
	for child in toolbar.get_children():
		toolbar.remove_child(child)
		child.queue_free()
	toolbar.add_child(button("Otvoriť JSON" if sk else "Open JSON", func(): file_dialog.popup_centered_ratio(0.7), true))
	toolbar.add_child(button("English story" if sk else "Slovenský príbeh", switch_language, true))
	for child in page.get_children():
		page.remove_child(child)
		child.queue_free()
	page.add_child(words(book.title.to_upper(), 16, Color("#f9c578")))
	page.add_child(words(book.current().title, 41, Color("#fff4d8")))
	page.add_child(words(book.current().text, 22, Color("#e0e9e9")))
	var options: Array = book.choices()
	for i in options.size():
		page.add_child(button(str(i+1) + "    " + options[i].label, choose.bind(i)))
	if options.is_empty():
		page.add_child(words("KONIEC" if sk else "END", 17, Color("#f9c578")))
	if book.history.size() > 1:
		page.add_child(button("Späť" if sk else "Back", back, true))
	page.add_child(button("Od začiatku" if sk else "Start over", restart, true))
	scroll.scroll_vertical = 0

func choose(i: int) -> void:
	if book.advance(i):
		refresh()

func back() -> void:
	book.previous()
	refresh()

func restart() -> void:
	book.restart()
	refresh()

func _unhandled_key_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and not book.history.is_empty():
		if event.keycode >= KEY_1 and event.keycode <= KEY_6:
			choose(event.keycode - KEY_1)
		elif event.keycode == KEY_BACKSPACE:
			back()
		elif event.keycode == KEY_R:
			restart()

func _process(delta: float) -> void:
	clock += delta
	queue_redraw()
	if not captured and clock > 0.7:
		captured = true
		for arg in OS.get_cmdline_user_args():
			if OS.has_feature("editor") and arg.begins_with("--capture="):
				await RenderingServer.frame_post_draw
				var path := arg.trim_prefix("--capture=")
				if FileAccess.file_exists(path):
					get_tree().quit(2)
					return
				get_tree().quit(get_viewport().get_texture().get_image().save_png(path))

func polygon(vertices: Array, tint: String) -> void:
	draw_colored_polygon(PackedVector2Array(vertices), Color(tint))

func _draw() -> void:
	var w := size.x
	var h := size.y
	var horizon := h * 0.65
	var x := w * 0.81
	var beacon := Vector2(x, horizon - 208)
	for i in 64:
		var ratio := float(i) / 64
		draw_rect(Rect2(0, ratio * horizon, w, horizon / 64.0 + 1), Color("#152b44").lerp(Color("#b66f69"), ratio))
	for i in 80:
		draw_circle(Vector2(fmod(i * 217.1,w), fmod(i * i * 7.3, h * 0.31)), 1.1 + 0.55 * sin(clock+i), Color("#e0cba6"))
	draw_circle(Vector2(w * 0.65, h * 0.26), 66, Color("#ffe4ac"))
	draw_circle(Vector2(w * 0.65+20, h * 0.26-12), 58, Color("#4b4352"))
	draw_rect(Rect2(0,horizon,w,h), Color("#244359"))
	for i in 100:
		var p := Vector2(fmod(i * 169.2,w) + sin(i+clock)*9, horizon + fmod(i*i*16.63,h-horizon))
		draw_line(p,p+Vector2(12+i%49,0),Color(0.6,0.82,0.88,0.33),1.6)
	var sweep := sin(clock * 0.53) * 0.12
	polygon([beacon,beacon+Vector2(-480,-65+sweep*470),beacon+Vector2(-480,58+sweep*470)],"#ffdf8429")
	polygon([Vector2(x-52,horizon+6), Vector2(x-23,horizon-192), Vector2(x+23,horizon-192), Vector2(x+52,horizon+6)],"#f1d8ae")
	polygon([Vector2(x-39,horizon-82), Vector2(x-32,horizon-137), Vector2(x+32,horizon-137), Vector2(x+39,horizon-82)],"#b85043")
	polygon([Vector2(x+5,horizon+5), Vector2(x+5,horizon-193), Vector2(x+23,horizon-193), Vector2(x+52,horizon+5)],"#503b4a60")
	draw_rect(Rect2(x-38,horizon-196,76,10),Color("#142d39"))
	draw_rect(Rect2(x-23,horizon-228,46,33),Color("#ffcc69"))
	draw_line(Vector2(x,horizon-230),Vector2(x,horizon-193),Color("#293843"),4)
	polygon([Vector2(x-35,horizon-228),Vector2(x,horizon-254),Vector2(x+35,horizon-228)],"#183341")
	draw_circle(beacon,37,Color("#ffd57738"))
	polygon([Vector2(w*.49,horizon+136),Vector2(x-102,horizon+30),Vector2(x-66,horizon-17),Vector2(x+58,horizon-11),Vector2(w,horizon-55),Vector2(w,h),Vector2(0,h)],"#142b36")
	# Small fishing boat and the reflected strip beneath the moon.
	for i in 17:
		var spark := Vector2(w*.63 + sin(i*31.12)*23 + cos(i+clock)*4,horizon+6+i*4)
		draw_line(spark, spark+Vector2(12+i%13,0),Color(1.0,0.82,0.39,.51),2.1)
	var boat := Vector2(w*.58,horizon+21+sin(clock*1.6)*2)
	polygon([boat-Vector2(43,0),boat+Vector2(41,0),boat+Vector2(25,11),boat+Vector2(-30,11)],"#0f2532")
	draw_rect(Rect2(boat+Vector2(-22,-17),Vector2(40,18)),Color("#233848"))
	draw_line(boat+Vector2(-26,-19),boat+Vector2(21,-19),Color("#142d39"),4)
	draw_line(boat+Vector2(5,-16),boat+Vector2(5,-42),Color("#152e39"),3)
	for i in 3:
		draw_rect(Rect2(boat+Vector2(-17+i*11,-14),Vector2(7,8)),Color("#ffcd68"))
	for i in 5:
		var bird := Vector2(w*.64+i*30,h*.41+sin(i*4.6)*16+cos(i+clock)*3)
		var wing := 3+sin(i+clock*2)
		draw_line(bird-Vector2(8,wing), bird,Color("#203342"),2)
		draw_line(bird, bird+Vector2(7,-wing-1),Color("#203342"),2)
	var left := Color("#0c1c26")
	var right := Color(left,0)
	draw_rect(Rect2(0,0,w*.31,h),left)
	draw_polygon(PackedVector2Array([Vector2(w*.31,0),Vector2(w*.71,0),Vector2(w*.71,h),Vector2(w*.31,h)]),PackedColorArray([left,right,right,left]))
