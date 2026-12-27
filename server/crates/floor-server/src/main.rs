use tokio::net::TcpListener;

#[tokio::main]
async fn main() -> std::io::Result<()> {
    let listener = TcpListener::bind(("127.0.0.1", 4777)).await?;
    println!("Floor Six: http://{}/", listener.local_addr()?);
    axum::serve(listener, floor_server::http::router()).await
}
