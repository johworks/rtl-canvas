{ python312Packages, fetchurl }:
python312Packages.buildPythonPackage {
  pname = "cocotbext-axi";
  version = "0.1.28";
  pyproject = true;
  src = fetchurl {
    url = "https://files.pythonhosted.org/packages/0d/dc/6cd75a8554dbb07a52a2ce4371e9045bf03b943ae40edfb7428a2413381d/cocotbext_axi-0.1.28.tar.gz";
    sha256 = "5d062185b9bb5476839a1d816821c4533b245f56f7b171b3f39130e26891ae37";
  };
  build-system = [ python312Packages.setuptools ];
  dependencies = with python312Packages; [ cocotb cocotb-bus ];
  doCheck = false; # Integration tests run against this repository's actual RTL.
  pythonImportsCheck = [ "cocotbext.axi" ];
}
