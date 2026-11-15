# Vendored asynchronous FIFO

Source: https://github.com/alexforencich/verilog-axis
Commit: `48ff7a7e2ef782cf778d47910cf85835c64b1bce`
Files copied unchanged: `rtl/axis_async_fifo.v`, `syn/vivado/axis_async_fifo.tcl`, and license.
License: MIT, retained both in the source header and COPYING.

The upstream repository is deprecated in favor of Taxi. We pin this self-contained,
permissively licensed Verilog implementation for a portable simulator demo, rather
than claiming it is actively maintained. Five instances carry packed AXI channel
payloads in cycle mode; frame/drop/pause features are disabled. The included Vivado
constraint reference is not applied by simulation. Physical CDC signoff is not
provided by this example. Both sides must participate in coordinated reset.
