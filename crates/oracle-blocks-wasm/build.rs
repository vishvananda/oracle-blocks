fn main() {
    println!("cargo:rerun-if-changed=Cargo.toml");
    let version = include_str!("Cargo.toml")
        .lines()
        .find_map(|line| {
            line.strip_prefix("oracle-ir-grammar = ")?
                .split_once("version = \"=")?
                .1
                .split_once('"')
                .map(|(version, _)| version)
        })
        .expect("Oracle Grammar must have an exact version pin");
    println!("cargo:rustc-env=ORACLE_GRAMMAR_VERSION={version}");
}
