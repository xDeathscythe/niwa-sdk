//! The web server. Every address goes through `server::router`.
mod server;

use std::{net::SocketAddr, process::ExitCode, sync::Arc};

use server::{App, StartError, config::Config};
use tokio::net::TcpListener;

#[tokio::main]
async fn main() -> ExitCode {
    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), StartError> {
    // Variables that are already set win over the file.
    match dotenvy::from_path(".env") {
        Err(error) if !error.not_found() => return Err(error.into()),
        _ => {}
    }
    let setting = |name: &str| std::env::var(name).ok().filter(|value| !value.is_empty());
    let config = Config::read(setting)?;
    let host = setting("HOST").unwrap_or_else(|| "127.0.0.1".into());
    let port = setting("PORT").unwrap_or_else(|| "3000".into());
    let listener = TcpListener::bind(format!("{host}:{port}")).await?;
    println!("http://{host}:{port}");
    let app = Arc::new(App::new(config)?);
    let service = server::router(app).into_make_service_with_connect_info::<SocketAddr>();
    axum::serve(listener, service).await?;
    Ok(())
}
