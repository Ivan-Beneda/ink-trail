extends Control

# Original illustration for Eleven Minutes. All coordinates below live on
# a 600 × 650 plate, from the operator's desk looking across the valley.
const SKY := Color("#131e30")
const STEEL := Color("#18253e")
const LAMP := Color("#ffd486")

var elapsed := 0.0
var lit := false

func advance(time: float) -> void:
	elapsed = time
	queue_redraw()

func set_lights(value: bool) -> void:
	if lit != value:
		lit = value
		queue_redraw()

func path(coords: Array, origin := Vector2.ZERO) -> PackedVector2Array:
	var pts := PackedVector2Array()
	for i in range(0, coords.size(), 2):
		pts.append(origin + Vector2(coords[i], coords[i + 1]))
	return pts

func paper(coords: Array, color: String, origin := Vector2.ZERO) -> void:
	var pts := path(coords, origin)
	var tint := Color(color)
	draw_colored_polygon(pts, tint)
	pts.append(pts[0])
	draw_polyline(pts, tint, 0.8, true)

func stroke(coords: Array, color: Color, width: float, origin := Vector2.ZERO) -> void:
	draw_polyline(path(coords, origin), color, width, true)

func fade(top: float, bottom: float, a: Color, b: Color) -> void:
	draw_polygon(path([-4,top,605,top,605,bottom,-4,bottom]), PackedColorArray([a,a,b,b]))

func glow(point: Vector2, radius: float, color: Color) -> void:
	for i in range(1, 21):
		draw_circle(point, radius * float(i) / 20, Color(color, color.a * 0.06))

func sky() -> void:
	fade(-1, 155, Color("#181c42"), Color("#373c77"))
	fade(155, 282, Color("#373c77"), Color("#dd807c"))
	fade(282, 392, Color("#dd807c"), Color("#ffc881"))
	for i in 77:
		var star := Vector2(fmod(i * 173.0 + 17, 561), fmod(i * i * 31 + 17 * i, 211) + 10)
		var pulse := .74 + .26 * sin(elapsed * 1.4 + i)
		draw_circle(star, 1.45 if i % 4 == 0 else .85, Color("#e1fff6", pulse), true, -1, true)
	for layer in 2:
		var prev := Vector2.ZERO
		for i in 33:
			var x := float(i * 20 - 20)
			var y := 174.0 - x * .25 + 32 * sin((x - 232) * .009 + elapsed * .12)
			y += 21 * layer + 9 * sin(x * .013 - elapsed * .3 + layer * 1.2)
			var edge := Vector2(x, y)
			var veil := Color("#84f5dc", .39 + .12 * sin(elapsed * .45))
			var clear := Color("#69ddd6", 0)
			if i:
				draw_polygon(PackedVector2Array([prev - Vector2(18,165), edge - Vector2(18,165), edge, prev]), PackedColorArray([clear,clear,veil,veil]))
				draw_line(prev, edge, Color("#adfcea6f"), 1.2, true)
			prev = edge
	var moon := Vector2(177, 174)
	glow(moon, 114, Color("#ffedb090"))
	draw_circle(moon, 45, Color("#fff5cf"), true, -1, true)
	draw_circle(moon + Vector2(-7,12), 12, Color("#f3d9ba"))
	draw_circle(moon + Vector2(13,-22), 5, Color("#f3d9ba"))

func mountains() -> void:
	paper([-40,315,100,234,139,262,232,188,273,258,308,235,373,302,433,272,501,195,551,231,638,159,638,480,-40,480], "#625485")
	paper([115,279,232,188,273,258,249,234,251,245,229,216,216,257,196,243,160,279,183,244], "#ffcfb3")
	paper([430,274,501,195,551,231,507,214,491,248,482,234,461,261,463,244], "#ffcfb3")
	paper([0,360,111,266,186,316,252,279,301,314,381,262,455,337,551,253,620,226,620,500,0,500], "#3c426a")
	paper([304,329,381,262,455,337,418,311,396,308,384,287,374,312,361,291,333,323,345,301], "#858cc2")
	paper([-30,353,102,334,206,363,270,331,357,342,433,385,486,318,638,259,638,598,-30,598], "#263250")
	for i in 21:
		var point := Vector2(162 + i * 6, 421 - i * 11 % 9)
		draw_rect(Rect2(point, Vector2(3,3)), LAMP)

func gondola() -> void:
	# Two wheels on the same straight cable, moving at constant vertical
	# offset from the clamp. Ease the car into both terminals.
	stroke([-70,360,540,131], STEEL, 2.4)
	stroke([-70,369,540,140], STEEL, 2.4)
	var x := 180.0 + (1 - cos(elapsed * PI / 11)) * 55.0
	var y := 360.0 - (x + 70) * 229.0 / 610.0
	var at := Vector2(x, y)
	stroke([0,0,6,18,23,18,23,31], STEEL, 4, at)
	stroke([-14,5,13,-5], STEEL, 4, at)
	paper([-9,30,53,30,58,77,47,90,-1,90,-12,80], "#cf553f", at)
	paper([-9,27,53,27,57,36,-12,36], "#ffd7ae", at)
	paper([-5,39,49,39,51,65,-7,65], "#13243a", at)
	paper([-2,42,17,42,17,60,-4,60], "#ffcd73", at)
	paper([22,42,46,42,48,60,22,60], "#ffcd73", at)
	paper([3,54,5,50,8,54,12,60,3,60], "#503445", at)
	paper([29,60,32,53,36,50,39,60], "#503445", at)
	stroke([-7,71,52,71], Color("#ffe0a2"), 3, at)
	stroke([5,89,45,89], STEEL, 4, at)

func pines() -> void:
	for i in 37:
		var x := 172.0 + i * 12
		var y := 456 + sin(i * .39) * 11 - i * .44
		var h := float(23 + i * 37 % 57) / 80.0
		paper([0,-80*h,-13*h,-44*h,-7*h,-47*h,-19*h,-22*h,-12*h,-26*h,-25*h,0,25*h,0,12*h,-26*h,19*h,-22*h,7*h,-47*h,13*h,-44*h], "#132942", Vector2(x,y))
	paper([-12,551,108,481,233,435,387,424,631,390,631,650,-12,650], "#142538")
	paper([245,476,378,420,605,385,605,570,507,544,415,496,331,449], "#ddaead")

func tower() -> void:
	stroke([407,326,466,68,518,326], STEEL, 5)
	stroke([466,69,466,29], STEEL, 5)
	for piece in [[433,215,496,215],[446,154,484,154],[451,128,481,128],[430,240,502,241],[422,284,508,284],[451,78,484,78],[453,59,480,59],[439,184,494,184]]:
		stroke(piece, STEEL, 5)
	stroke([423,282,501,240,437,216,480,154,456,128,468,83,477,128,446,154,497,216,430,240,508,282], STEEL, 2.5)
	var light := Vector2(466,31)
	draw_circle(light, 5, Color("#ff7049"), true, -1, true)
	if lit:
		glow(light, 33, Color("#ffc67566"))
		var reach := 22.0 + 5.0 * sin(elapsed * 2.2)
		draw_arc(light, 11, 0, TAU, 30, LAMP, 2, true)
		for a in [0.0, PI]:
			draw_arc(light, reach, a - .78, a + .78, 20, LAMP, 2.6, true)

func hut() -> void:
	paper([324,342,437,291,579,305,579,434,322,464], "#86443d")
	paper([437,299,579,313,579,434,438,450], "#502d3b")
	for i in 8:
		stroke([438,338 + 14*i,578,343 + 12*i], Color("#381f32ad"), 1.4)
	paper([290,357,355,273,506,261,598,315,443,330,369,291], "#18243c")
	paper([287,347,350,268,510,254,598,309,440,319,370,280,301,352], "#ebced0")
	paper([502,263,502,226,530,226,530,276], "#202539")
	paper([496,222,535,219,535,233,496,233], "#ffe6cb")
	paper([378,355,425,355,425,451,378,456], "#18243c")
	draw_rect(Rect2(454,348,94,45), STEEL)
	draw_rect(Rect2(338,371,30,45), STEEL)
	var amber := Color("#ffb053")
	draw_rect(Rect2(459,353,84,34), amber)
	draw_rect(Rect2(343,376,20,35), amber)
	draw_rect(Rect2(383,361,37,23), amber)
	glow(Vector2(501,371), 57, Color("#ffd08622"))
	for x in [481,501,523]:
		draw_line(Vector2(x,351), Vector2(x,390), Color("#4f2c3c"), 4)
	draw_line(Vector2(352,377), Vector2(352,411), Color("#4f2c3c"), 4)
	draw_circle(Vector2(413,414), 3, LAMP)
	stroke([326,462,444,445,592,430], Color("#ffe7ce"), 6)

func foreground() -> void:
	paper([101,575,274,465,389,452,300,520,484,478,410,529,607,475,607,650,0,650], "#454673")
	paper([0,622,155,528,369,456,305,515,383,503,267,578,575,461,621,454,621,650,0,650], "#1e3048")
	stroke([381,448,210,533], STEEL, 2)
	stroke([429,442,345,531], STEEL, 2)
	for post in [[347,469,427,6],[287,496,449,7],[219,530,476,8],[359,514,462,7]]:
		var light := Vector2(post[0],post[2])
		draw_line(Vector2(post[0],post[1]), light, STEEL, 4)
		if lit:
			glow(light, post[3]*4.5, Color("#ffc982ba"))
		draw_circle(light, post[3], Color("#ffefa7") if lit else Color("#89809c"), true, -1, true)
	paper([367,650,462,579,487,553,516,562,555,489,623,472,623,652], "#0c1e31")
	paper([-30,650,69,549,221,521,181,579,266,552,211,651], "#0c1e31")
	for i in 96:
		var x := fposmod(i * 73 + 37 - elapsed * 6, 625.0)
		var y := fposmod(i * i * 31 + 29 * i + elapsed * 19, 650.0)
		var r := 1.9 if i % 5 == 0 else .9
		draw_circle(Vector2(x,y), r, Color("#fff9f48c"), true, -1, true)

func _draw() -> void:
	if size.x <= 0 or size.y <= 72:
		return
	var w := size.x
	var h := size.y
	draw_rect(Rect2(Vector2.ZERO, size), SKY)
	draw_set_transform(Vector2(w * .447,72), 0, Vector2(w * .553 / 600.0,(h - 72.0) / 650.0))
	sky()
	mountains()
	gondola()
	pines()
	tower()
	hut()
	foreground()
	draw_set_transform(Vector2.ZERO)
	var clear := Color(SKY, 0)
	draw_rect(Rect2(0,0,w*.5,h), SKY)
	draw_polygon(path([w*.5,0,w*.65,0,w*.65,h,w*.5,h]), PackedColorArray([SKY,clear,clear,SKY]))
	draw_rect(Rect2(0,0,w,72), Color("#0f1a2a"))
	draw_line(Vector2(0,72), Vector2(w,72), Color("#66869885"), 1)
