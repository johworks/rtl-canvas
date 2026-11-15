reg response_pending=0;
// One write and one read transaction at a time. Address and write data handshakes
// are independent: W may arrive first and is backpressured until AW is stored.
reg [31:0] mem [0:1023];
reg write_active=0, read_active=0, b_valid=0, r_valid=0;
reg [15:0] waddr=0, raddr=0;
reg [8:0] wleft=0, rleft=0;
reg [3:0] wid=0, rid=0;
reg werror=0, rerror=0;
reg [1:0] bresp=0;
reg [31:0] rdata=0;
reg rlast=0;
// Hold accepted output payloads and VALID until READY, even if stall changes.
assign s_axi_awready = !rst && !write_active && !b_valid && !response_pending && !stall[0];
assign s_axi_wready = !rst && write_active && !stall[1];
assign s_axi_bvalid = b_valid;
assign s_axi_bid = wid;
assign s_axi_bresp = bresp;
assign s_axi_arready = !rst && !read_active && !r_valid && !stall[3];
assign s_axi_rvalid = r_valid;
assign s_axi_rid = rid;
assign s_axi_rresp = rerror ? 2'b10 : 2'b00;
assign s_axi_rdata = rdata;
assign s_axi_rlast = rlast;
function automatic valid_address(input [15:0] addr,input [7:0] len,input [2:0] size,input [1:0] burst,input lock);
  reg [16:0] last_byte;
  begin
    last_byte={1'b0,addr}+(({9'b0,len}+17'd1)<<2)-17'd1;
    valid_address=(addr[1:0]==0 && size==3'd2 && burst==2'b01 && !lock && len<16 && last_byte<4096);
  end
endfunction
integer lane;
always @(posedge clk or posedge rst) begin
  if(rst) begin
    write_active<=0;read_active<=0;b_valid<=0;r_valid<=0;
    waddr<=0;raddr<=0;wleft<=0;rleft<=0;wid<=0;rid<=0;werror<=0;rerror<=0;bresp<=0;rdata<=0;rlast<=0;
  end else begin
    if(s_axi_awvalid && s_axi_awready) begin
      write_active<=1;waddr<=s_axi_awaddr;wleft<={1'b0,s_axi_awlen}+9'd1;wid<=s_axi_awid;
      werror<=!valid_address(s_axi_awaddr,s_axi_awlen,s_axi_awsize,s_axi_awburst,s_axi_awlock);
    end
    if(s_axi_wvalid && s_axi_wready) begin
      if(!werror) for(lane=0;lane<4;lane=lane+1) if(s_axi_wstrb[lane]) mem[waddr[11:2]][lane*8+:8]<=s_axi_wdata[lane*8+:8];
      if(s_axi_wlast != (wleft==1)) werror<=1;
      waddr<=waddr+16'd4;wleft<=wleft-9'd1;
      if(wleft==1) begin write_active<=0; end
    end
    // Response generation may be stalled before VALID, never after assertion.
    if(!write_active && wleft==0 && !b_valid && response_pending && !stall[2]) begin
      b_valid<=1;bresp<=werror?2'b10:2'b00;
    end
    if(b_valid && s_axi_bready) b_valid<=0;
    if(s_axi_arvalid && s_axi_arready) begin
      read_active<=1;raddr<=s_axi_araddr;rleft<={1'b0,s_axi_arlen}+9'd1;rid<=s_axi_arid;
      rerror<=!valid_address(s_axi_araddr,s_axi_arlen,s_axi_arsize,s_axi_arburst,s_axi_arlock);
    end
    if(r_valid && s_axi_rready) r_valid<=0;
    if(read_active && (!r_valid || s_axi_rready) && !stall[4]) begin
      rdata<=rerror ? 32'b0 : mem[raddr[11:2]] ^ (inject_fault?32'b1:32'b0);
      r_valid<=1;rlast<=(rleft==1);raddr<=raddr+16'd4;rleft<=rleft-9'd1;
      if(rleft==1) read_active<=0;
    end
  end
end
// Keep the outstanding write response separate from the data-channel state.
always @(posedge clk or posedge rst) begin
  if(rst) response_pending<=0;
  else begin
    if(s_axi_wvalid && s_axi_wready && wleft==1) response_pending<=1;
    if(!write_active && wleft==0 && !b_valid && response_pending && !stall[2]) response_pending<=0;
  end
end
