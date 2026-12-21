extends SceneTree
# Voice support, tried with a made-up tone because no recordings exist yet.
var fails:=0
func check(ok:bool,what:String)->void:
	print("PASS " if ok else "FAIL ",what)
	if not ok:fails+=1
func _initialize()->void:call_deferred("run")
func tone(seconds:float)->AudioStreamWAV:
	var s:=AudioStreamWAV.new()
	s.format=AudioStreamWAV.FORMAT_16_BITS
	s.mix_rate=22050
	var d:=PackedByteArray()
	d.resize(int(seconds*22050)*2)
	for i in d.size()/2:d.encode_s16(i*2,int(sin(i*0.06)*20000))
	s.data=d
	return s
func run()->void:
	var game=load("res://war_camp.tscn").instantiate()
	root.add_child(game)
	await physics_frame
	var found:=0
	for l in game.seq.lines:
		if game.voice.stream_for(l.id)!=null:found+=1
	print("  recordings present: ",found)
	game.voice.library={"briefing_01":tone(30.0)}
	game.toggle_auto()
	while game.seq.index<0 or not game.speech_started:await physics_frame
	await physics_frame
	check(game.voice.player.playing,"line 1 plays its recording")
	check(game.seq.seconds_left>29.0,"automatic reading waits for the whole recording (%.1f s)"%game.seq.seconds_left)
	game.toggle_pause()
	check(game.voice.player.stream_paused,"pause holds the voice")
	game.toggle_pause()
	# a face with a mouth shape, standing in for the rigs still to come
	var box:=ArrayMesh.new()
	box.add_blend_shape("jawOpen")
	var a:=[]
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX]=PackedVector3Array([Vector3.ZERO,Vector3.RIGHT,Vector3.UP])
	a[Mesh.ARRAY_NORMAL]=PackedVector3Array([Vector3.BACK,Vector3.BACK,Vector3.BACK])
	var b:=[]
	b.resize(3)
	b[0]=a[0]
	b[1]=a[1]
	box.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,a,[b])
	var face:=MeshInstance3D.new()
	face.mesh=box
	game.actors.roderic.add_child(face)
	game.voice.speak("briefing_01",game.actors.roderic)
	check(game.voice.mouths.size()==1,"finds the mouth shape on a face that has one")
	game.voice.open=0.6
	game.voice.move_mouths()
	check(is_equal_approx(face.get_blend_shape_value(0),0.6),"mouth shape follows the loudness value")
	game.seq.advance()
	await physics_frame
	check(not game.voice.player.playing and face.get_blend_shape_value(0)==0.0,"next line silences the voice and closes the mouth")
	check(game.seq.seconds_left<29.0,"a line without a recording keeps its reading time")
	print("VOICE failures ",fails)
	quit(1 if fails else 0)
