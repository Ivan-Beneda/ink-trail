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

var ui := SystemFont.new()
var serif := SystemFont.new()
var large := false
var journal := false
var offset := 0
var motion := true
var elapsed := 0.0
const IVORY := Color("#fff1d2")
const GOLD := Color("#ffcd84")
const PALE := Color("#cfdfed")

func _ready() -> void:
	ui.font_names = PackedStringArray(["Segoe UI", "Arial", "Noto Sans"])
	serif.font_names = PackedStringArray(["Georgia", "Cambria", "Noto Serif"])
	get_window().min_size = Vector2i(850, 530)
	Engine.max_fps = 60
	var args := OS.get_cmdline_user_args()
	sk = args.has("--sk")
	var path := "res://story-sk.json" if sk else "res://story-en.json"
	for arg in args:
		if arg.begins_with("--story="):
			path = arg.trim_prefix("--story=")
	add_child(toolbar)
	toolbar.position = Vector2(0,14)
	toolbar.add_theme_constant_override("separation", 13)
	add_child(error_dialog)
	file_dialog.file_mode = FileDialog.FILE_MODE_OPEN_FILE
	file_dialog.access = FileDialog.ACCESS_FILESYSTEM
	file_dialog.filters = PackedStringArray(["*.json ; Ink Trail"])
	file_dialog.file_selected.connect(open_book)
	add_child(file_dialog)
	get_window().files_dropped.connect(drop_files)
	add_child(scroll)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.follow_focus = true
	scroll.add_child(page)
	page.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	page.add_theme_constant_override("separation", 16)
	resized.connect(place)
	place()
	if not open_book(path):
		if args.has("--check"):
			get_tree().quit(1)
			return
		open_book("res://story-en.json")
	for arg in args:
		if arg.begins_with("--route="):
			if not book.replay(arg.trim_prefix("--route=")):
				printerr("Invalid route")
				get_tree().quit(5)
				return
			print("Route reached ", book.current().id, " / visible options ", book.choices().size())
	large = args.has("--large")
	motion = not args.has("--still")
	journal = args.has("--journal")
	refresh()
	if args.has("--check"):
		await get_tree().process_frame
		await get_tree().process_frame
		if page.get_child_count() < 4 or toolbar.size.x > size.x - toolbar.position.x or toolbar.get_child(1).size.x < 80:
			get_tree().quit(2)
			return
		print("Reader ready: ", book.title, " / ", book.current().title)
		if args.has("--sample-test"):
			book.restart()
			for idx in [1,0,0]:
				if not book.advance(idx):
					get_tree().quit(3)
					return
			if book.current().id != "s6":
				get_tree().quit(4)
				return
			print("Reached ending s6")
			mark_here()
			restart()
			open_marker()
			if book.current().id != "s6":
				get_tree().quit(6)
				return
			toggle_journal()
			rewind(1)
			if journal or not book.history.back().flags.is_empty() or book.current().id != "s3":
				get_tree().quit(7)
				return
			print("Marker and journal verified")
		get_tree().quit()

func open_book(path: String) -> bool:
	if path.get_extension().to_lower() != "json" or not book.load_story(path):
		error_dialog.dialog_text = "Neplatný súbor Ink Trail." if sk else "Invalid Ink Trail file."
		error_dialog.popup_centered()
		return false
	journal = false
	refresh()
	return true

func switch_language() -> void:
	sk = not sk
	open_book("res://story-sk.json" if sk else "res://story-en.json")

func drop_files(files: PackedStringArray) -> void:
	if files.size() == 1:
		open_book(files[0])

func place() -> void:
	var margin := minf(76.0, size.x * 0.063)
	var width := minf(580.0, size.x * 0.48)
	toolbar.position.x = margin
	scroll.position = Vector2(margin, 108.0)
	scroll.size = Vector2(width, size.y - 144.0)
	page.custom_minimum_size.x = width - 18.0
	queue_redraw()

func words(content: String, height: int, tint: Color, literary := false, wrap := true) -> Label:
	var label := Label.new()
	label.text = content
	if wrap:
		label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	label.add_theme_font_override("font", serif if literary else ui)
	label.add_theme_font_size_override("font_size", height)
	label.add_theme_constant_override("line_spacing", 8)
	label.add_theme_color_override("font_color", tint)
	return label

func button(content: String, action: Callable, subtle: bool = false, hint: String = "") -> Button:
	var btn := Button.new()
	btn.text = content
	btn.tooltip_text = hint
	btn.alignment = HORIZONTAL_ALIGNMENT_CENTER if subtle else HORIZONTAL_ALIGNMENT_LEFT
	btn.custom_minimum_size.y = 42 if subtle else 58
	if not subtle:
		btn.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	btn.add_theme_font_override("font", ui)
	btn.add_theme_font_size_override("font_size", 17 if subtle else (27 if large else 21))
	for key in ["normal", "hover", "pressed", "focus", "disabled"]:
		var panel := StyleBoxFlat.new()
		panel.bg_color = Color("#152f40") if subtle else Color("#1b3c4d")
		if key == "hover" or key == "pressed":
			panel.bg_color = Color("#2f5368")
		panel.set_content_margin_all(10 if subtle else 15)
		panel.set_corner_radius_all(5)
		panel.set_border_width_all(1)
		panel.border_color = Color("#305266") if subtle else Color("#4b6b78")
		if key == "focus":
			panel.bg_color = Color.TRANSPARENT
			panel.set_border_width_all(2)
			panel.border_color = GOLD
		if key == "disabled":
			panel.bg_color = Color("#0e2230")
			panel.border_color = Color("#213a47")
		btn.add_theme_stylebox_override(key, panel)
	btn.add_theme_color_override("font_color", PALE if subtle else IVORY)
	btn.add_theme_color_override("font_disabled_color", Color("#7d939f"))
	btn.add_theme_color_override("font_hover_color", GOLD)
	btn.pressed.connect(action)
	return btn

func row() -> HBoxContainer:
	var bar := HBoxContainer.new()
	bar.add_theme_constant_override("separation", 9)
	page.add_child(bar)
	return bar

func reset_panel(panel: Container) -> void:
	for child in panel.get_children():
		panel.remove_child(child)
		child.queue_free()
	panel.reset_size()

func refresh() -> void:
	var keep_focus := page.is_ancestor_of(get_viewport().gui_get_focus_owner()) if get_viewport().gui_get_focus_owner() != null else false
	reset_panel(toolbar)
	toolbar.add_child(words("Ink Trail   /", 24, IVORY, true, false))
	toolbar.add_child(button("Otvoriť JSON" if sk else "Open JSON", func(): file_dialog.popup_centered_ratio(0.7), true))
	toolbar.add_child(button("English story" if sk else "Slovenský príbeh", switch_language, true))
	toolbar.add_child(button(("Čítať" if sk else "Read") if journal else ("Denník" if sk else "Journal") + "  J", toggle_journal, true))
	toolbar.add_child(button("A−" if large else "A+", toggle_type, true, "Veľkosť písma" if sk else "Text size"))
	var still := "Zastaviť pohyb" if sk else "Pause motion"
	var animate := "Spustiť pohyb" if sk else "Resume motion"
	toolbar.add_child(button(still if motion else animate, toggle_motion, true, "M"))
	reset_panel(page)
	var current: Dictionary = book.current()
	var state: Dictionary = book.history.back()
	var number := "%02d" % book.history.size()
	page.add_child(words(book.title.to_upper() + "     /     " + number, 17, GOLD))
	if journal:
		page.add_child(words("Denník" if sk else "Journal", 48, IVORY, true))
		page.add_child(words("Výberom kroku sa vrátiš k jeho rozhodnutiam a predmetom." if sk else "Choose a step to return to its decisions and inventory.", 20, PALE))
		offset = clampi(offset, 0, book.history.size()-1)
		if book.history.size() > 48:
			var pages := row()
			if offset > 0:
				pages.add_child(button("Novšie" if sk else "Newer", journal_page.bind(-48), true))
			if offset + 48 < book.history.size():
				pages.add_child(button("Staršie" if sk else "Older", journal_page.bind(48), true))
		for i in range(book.history.size()-1-offset, maxi(-1,book.history.size()-49-offset), -1):
			var entry: Dictionary = book.history[i]
			var tag := "   ·   " + ", ".join(entry.flags.keys()) if entry.flags.size() else ""
			page.add_child(button("%02d    " % (i+1) + book.chapters[entry.at].title + tag, rewind.bind(i)))
	else:
		page.add_child(words(current.title, 60 if large else 52, IVORY, true))
		if current.text != "":
			page.add_child(words(current.text, 31 if large else 24, Color("#f0eee3"), true))
		if state.flags.size():
			var items := "Predmety" if sk else "Inventory"
			page.add_child(words(items + "     /     " + "   ·   ".join(state.flags.keys()), 18, GOLD))
		var options: Array = book.choices()
		for i in options.size():
			page.add_child(button(str(i+1) + "     " + options[i].label, choose.bind(i)))
		if options.is_empty():
			var end := "KONIEC" if sk else "THE END"
			var locked := "Žiadna voľba nie je dostupná. Vráť sa o krok." if sk else "All choices are locked. Try an earlier step."
			page.add_child(words(end if current.choices.is_empty() else locked, 20, GOLD))
		var nav := row()
		var prev := button("Späť" if sk else "Back", back, true, "Backspace")
		prev.disabled = book.history.size() == 1
		nav.add_child(prev)
		nav.add_child(button("Od začiatku" if sk else "Restart", restart, true, "R"))
		nav.add_child(button("Uložiť záložku" if sk else "Set bookmark", mark_here, true, "B"))
		var read := button("Na záložku" if sk else "Go to bookmark", open_marker, true, "L")
		read.disabled = book.marker.is_empty()
		nav.add_child(read)
		if not book.marker.is_empty():
			var name: String = book.chapters[book.marker.back().at].title
			page.add_child(words(("Záložka do zatvorenia" if sk else "Session bookmark") + "     /     " + name, 16, GOLD))
		else:
			page.add_child(words("1–6   voľba      Backspace   späť      R   odznova" if sk else "1–6   choose      Backspace   back      R   restart", 16, Color("#aac0cf")))
	if keep_focus:
		for item in page.find_children("*", "Button", true, false):
			if not item.disabled:
				item.grab_focus()
				break
	scroll.scroll_vertical = 0
	queue_redraw()

func journal_page(count: int) -> void:
	offset += count
	refresh()

func toggle_type() -> void:
	large = not large
	refresh()

func toggle_motion() -> void:
	motion = not motion
	refresh()

func mark_here() -> void:
	book.save_point()
	refresh()

func open_marker() -> void:
	if book.restore_point():
		journal = false
		refresh()

func toggle_journal() -> void:
	offset = 0
	journal = not journal
	refresh()

func rewind(i: int) -> void:
	if book.rewind(i):
		journal = false
		refresh()

func choose(i: int) -> void:
	if not journal and book.advance(i):
		refresh()

func back() -> void:
	if journal:
		journal = false
	else:
		book.previous()
	refresh()

func restart() -> void:
	journal = false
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
		elif event.keycode == KEY_J or (event.keycode == KEY_ESCAPE and journal):
			toggle_journal()
		elif event.keycode == KEY_B:
			mark_here()
		elif event.keycode == KEY_L:
			open_marker()
		elif event.keycode == KEY_M:
			toggle_motion()
		elif event.keycode in [KEY_EQUAL, KEY_PLUS, KEY_MINUS] or event.keycode == KEY_KP_ADD:
			toggle_type()

func _process(delta: float) -> void:
	elapsed += delta
	if motion:
		clock += delta
		queue_redraw()
	if not captured and elapsed > 0.7:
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
	var horizon := h * 0.667
	var x := w * 0.833
	var lit: bool = not book.history.is_empty() and book.history.back().flags.has("light")
	var beacon := Vector2(x, horizon - 208)
	var base := Color("#172c4a")
	var dusk := Color("#885b6a")
	var shore := Color("#f6af75")
	for i in 148:
		var ratio := float(i) / 148
		var tint := base.lerp(dusk, ratio * 1.48) if ratio < 0.67 else dusk.lerp(shore, (ratio - 0.67) * 3.0)
		draw_rect(Rect2(0, ratio * horizon, w, horizon / 148.0 + 1), tint)
	for i in 80:
		draw_circle(Vector2(fmod(i * 217.1,w), fmod(i * i * 7.3, h * 0.31)), 1.1 + 0.55 * sin(clock+i), Color("#e0cba6"))
	var moon := Vector2(w * .662, h * 0.237)
	for i in 8:
		draw_circle(moon, 63 + i * 7, Color("#ffdfac08"))
	draw_circle(moon, 62, Color("#ffedbe"),true,-1.0,true)
	for i in 7:
		var cloud := Vector2(w * .61 + fmod(107.0*i + clock * 1.4,w*.54), h*.31 + fmod(i*73.0, h*.26))
		polygon([cloud,cloud+Vector2(53,-7),cloud+Vector2(68,-5),cloud+Vector2(95,-11),cloud+Vector2(169,-4),cloud+Vector2(257,0)],"#ffdbb331")
	polygon([Vector2(w*.33,horizon),Vector2(w*.55,horizon-42),Vector2(w*.59,horizon-40),Vector2(w*.62,horizon-23),Vector2(w*.69,horizon-37),Vector2(w*.78,horizon-61),Vector2(w*.81,horizon-55),Vector2(w,horizon-100),Vector2(w,horizon)],"#926572")
	polygon([Vector2(w*.42,horizon),Vector2(w*.56,horizon-21),Vector2(w*.64,horizon-5),Vector2(w*.68,horizon-1),Vector2(w*.8,horizon-37),Vector2(w,horizon-65),Vector2(w,horizon)],"#5b5369")
	for i in 14:
		var low := 2+fmod(i*18.72,13)
		draw_rect(Rect2(w*.69+i*8,horizon-low,6,low),Color("#444458"))
		draw_rect(Rect2(w*.69+i*8,horizon-low+1,2,2),GOLD)
	for i in 96:
		var r := float(i)/96.0
		draw_rect(Rect2(0,horizon+(h-horizon)*r,w,(h-horizon)/96.0+1),Color("#607e90").lerp(Color("#182e42"),r))
	for i in 100:
		var p := Vector2(fmod(i * 169.2,w) + sin(i+clock)*9, horizon + fmod(i*i*16.63,h-horizon))
		draw_line(p,p+Vector2(12+i%49,0),Color(0.6,0.82,0.88,0.33),1.6)
	var sweep := sin(clock * 0.53) * 0.12
	if lit:
		polygon([beacon,beacon+Vector2(-480,-65+sweep*470),beacon+Vector2(-480,58+sweep*470)],"#ffdf8467")
	polygon([Vector2(x-52,horizon+6), Vector2(x-23,horizon-192), Vector2(x+23,horizon-192), Vector2(x+52,horizon+6)],"#f1d8ae")
	polygon([Vector2(x-39,horizon-82), Vector2(x-32,horizon-137), Vector2(x+32,horizon-137), Vector2(x+39,horizon-82)],"#b85043")
	polygon([Vector2(x+5,horizon+5), Vector2(x+5,horizon-193), Vector2(x+23,horizon-193), Vector2(x+52,horizon+5)],"#503b4a60")
	draw_rect(Rect2(x-38,horizon-196,76,10),Color("#142d39"))
	draw_rect(Rect2(x-23,horizon-228,46,33),Color("#ffcc69") if lit else Color("#495669"))
	draw_line(Vector2(x,horizon-230),Vector2(x,horizon-193),Color("#293843"),4)
	polygon([Vector2(x-35,horizon-228),Vector2(x,horizon-254),Vector2(x+35,horizon-228)],"#183341")
	for i in 2:
		var y := horizon - 169 + 99*i
		draw_rect(Rect2(x-16,y,10,20),Color("#132d40"))
		draw_rect(Rect2(x-14,y+3,6,10),Color("#ffd670"))
	draw_rect(Rect2(x-12,horizon-38,19,38), Color("#43374a"))
	draw_line(Vector2(x,horizon-272),Vector2(x,horizon-253),Color("#163041"),3)
	draw_circle(Vector2(x,horizon-272), 4, Color("#183341"))
	for i in 7:
		draw_line(Vector2(x-36+12*i,horizon-211),Vector2(x-36+12*i,horizon-193),Color("#183341"),2)
	draw_line(Vector2(x-37,horizon-211),Vector2(x+37,horizon-211),Color("#183341"),2)
	if lit:
		for i in 5:
			draw_circle(beacon,24+i*12,Color("#ffd57723"))
		draw_circle(beacon,8,IVORY)
	draw_rect(Rect2(x+51,horizon-66,90,54), Color("#af7263"))
	draw_rect(Rect2(x+116,horizon-66,25,54), Color("#564052"))
	polygon([Vector2(x+42,horizon-62),Vector2(x+62,horizon-94),Vector2(x+130,horizon-94),Vector2(x+151,horizon-62)],"#42354a")
	for i in 3:
		draw_rect(Rect2(x+62+19*i,horizon-52,9,16),GOLD)
	draw_rect(Rect2(x+79,horizon-108,9,27),Color("#41334a"))
	polygon([Vector2(w*.49,horizon+136),Vector2(x-102,horizon+30),Vector2(x-66,horizon-17),Vector2(x+58,horizon-11),Vector2(w,horizon-55),Vector2(w,h),Vector2(0,h)],"#142b36")
	# Small fishing boat and the reflected strip beneath the moon.
	for i in 17:
		var spark := Vector2(w*.656 + sin(i*31.12)*23 + cos(i+clock)*4,horizon+6+i*4)
		draw_line(spark, spark+Vector2(12+i%13,0),Color(1.0,0.82,0.39,.51),2.1)
	var boat := Vector2(w*.6,horizon+25+sin(clock*1.6)*2)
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
	for i in 6:
		var post := Vector2(x-64+i*52,horizon-17+sin(i*4.6)*5)
		draw_line(post, post+Vector2(0,-29),Color("#302d40"),4)
		if i<5:
			draw_polyline(PackedVector2Array([post+Vector2(0,-25),post+Vector2(26,-15),post+Vector2(52,-22)]),Color("#302d40"),2)
	polygon([Vector2(w*.59,h*.925),Vector2(w*.74,horizon+34),Vector2(w*.81,horizon+6),Vector2(w*.87,horizon-6),Vector2(w*.77,horizon+49),Vector2(w*.85,h*.79),Vector2(w*.7,h*.91)],"#1f3945")
	polygon([Vector2(w*.56,h),Vector2(w*.75,h*.803),Vector2(w*.82,h*.756),Vector2(w*.87,h*.757),Vector2(w,h*.671),Vector2(w,h)],"#1a3240")
	for i in 6:
		var len := 30+i*16
		var point := Vector2(w*.821-18*i, horizon+26+10*i)
		draw_line(point,point+Vector2(len*.76,-4),Color("#415364"),3)
	for i in 54:
		var blade := Vector2(w*.585+i*w*.008, h*(.99-i*.0029)+sin(i*4.6)*12)
		var dy := -12-fmod(i*17.3,27)
		draw_line(blade, blade+Vector2(3+sin(clock+i)*4,dy),Color("#34505a"),2)
		draw_line(blade, blade+Vector2(-9,dy*.5),Color("#45616b"),2)
		if i % 4 == 2:
			draw_circle(blade+Vector2(3+sin(clock+i)*4,dy),3,Color("#c88164"))
	polygon([Vector2(w*.51,h),Vector2(w*.72,h*.906),Vector2(w*.89,h*.883),Vector2(w,h*.79),Vector2(w,h)],"#0e2634")
	var left := Color("#0b1c29")
	var right := Color(left,0)
	draw_rect(Rect2(0,0,w*.482,h),left)
	draw_polygon(PackedVector2Array([Vector2(w*.482,0),Vector2(w*.654,0),Vector2(w*.654,h),Vector2(w*.482,h)]),PackedColorArray([left,right,right,left]))

	draw_rect(Rect2(0,0,w,72),Color("#0b1a2b9f"))
	draw_line(Vector2(0,72),Vector2(w,72),Color("#66869864"),1)
