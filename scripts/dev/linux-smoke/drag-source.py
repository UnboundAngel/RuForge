#!/usr/bin/env python3
# A real GTK3 XDND drag source for linux-smoke.mjs: a small window that offers one file URI, so a
# drop onto RuForge goes through WebKitGTK's native drop path the way a file manager drag does.
# usage: drag-source.py <file-uri> <x> <y>; prints "ready <xid>" once mapped, exits on drag end.
import sys

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
gi.require_version("GdkX11", "3.0")
from gi.repository import Gdk, GdkX11, GLib, Gtk  # noqa: E402,F401

uri, x, y = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])

win = Gtk.Window(title="linux-smoke drag source")
win.set_decorated(False)
win.set_default_size(200, 120)
win.move(x, y)
box = Gtk.EventBox()
box.add(Gtk.Label(label="drag me"))
win.add(box)

box.drag_source_set(Gdk.ModifierType.BUTTON1_MASK, [], Gdk.DragAction.COPY)
box.drag_source_add_uri_targets()


def on_get(_w, _ctx, data, _info, _time):
    data.set_uris([uri])


def on_end(_w, _ctx):
    print("drag-end", flush=True)
    GLib.timeout_add(200, Gtk.main_quit)


box.connect("drag-data-get", on_get)
box.connect("drag-end", on_end)
win.connect("destroy", Gtk.main_quit)


def on_map(_w, _e):
    print(f"ready {win.get_window().get_xid()}", flush=True)


win.connect("map-event", on_map)
win.show_all()
GLib.timeout_add_seconds(30, Gtk.main_quit)
Gtk.main()
