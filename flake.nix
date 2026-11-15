{
  description = "RTL Canvas development tools";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  outputs = { nixpkgs, ... }:
    let systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
    in {
      devShells = nixpkgs.lib.genAttrs systems (system:
        let
          pkgs = import nixpkgs { inherit system; };
          base = [ pkgs.nodejs_24 pkgs.git pkgs.gnumake ];
          python = pkgs.python312.override {
            packageOverrides = final: prev: {
              # Pinned nixpkgs uses legacy setuptools for cocotb 2.1.0 but misses
              # its git version plugin, producing metadata version 0.0.0.
              # Set the known release version explicitly until nixpkgs fixes it.
              cocotb = prev.cocotb.overridePythonAttrs (old: {
                propagatedBuildInputs = (old.propagatedBuildInputs or []) ++ [ final.pytest ];
                postPatch = (old.postPatch or "") + ''
                  substituteInPlace pyproject.toml --replace-fail 'dynamic = ["version"]' 'version = "2.1.0"'
                '';
              });
              cocotbext-axi = pkgs.callPackage ./nix/cocotbext-axi.nix { python312Packages = final; };
            };
          };
        in {
          default = pkgs.mkShell { packages = base; };
          sim = pkgs.mkShell { packages = base ++ [ pkgs.verilator pkgs.iverilog (python.withPackages (p: [ p.cocotb p.cocotb-bus p.cocotbext-axi ])) ]; };
        });
    };
}
