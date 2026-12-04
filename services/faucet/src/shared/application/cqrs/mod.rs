//! CQRS Base Traits
//!
//! Provides Command, Query, and Handler traits for CQRS pattern implementation.

use async_trait::async_trait;

/// Marker trait for commands (write operations).
///
/// Commands represent intentions to change state.
pub trait Command: Send + Sync {
    /// The output type of the command.
    type Output: Send;
    /// The error type of the command.
    type Error: Send;
}

/// Handler for commands.
#[async_trait]
pub trait CommandHandler<C: Command>: Send + Sync {
    /// Output type - must match Command::Output.
    type Output: Send;
    /// Error type - must match Command::Error.
    type Error: Send;

    /// Handle the command.
    async fn handle(&self, command: C) -> Result<Self::Output, Self::Error>;
}

/// Marker trait for queries (read operations).
///
/// Queries represent requests for data without side effects.
pub trait Query: Send + Sync {
    /// The output type of the query.
    type Output: Send;
    /// The error type of the query.
    type Error: Send;
}

/// Handler for queries.
#[async_trait]
pub trait QueryHandler<Q: Query>: Send + Sync {
    /// Output type - must match Query::Output.
    type Output: Send;
    /// Error type - must match Query::Error.
    type Error: Send;

    /// Handle the query.
    async fn handle(&self, query: Q) -> Result<Self::Output, Self::Error>;
}

#[cfg(test)]
mod tests {
    use super::*;

    struct TestCommand {
        value: i32,
    }

    impl Command for TestCommand {
        type Output = i32;
        type Error = String;
    }

    struct TestHandler;

    #[async_trait]
    impl CommandHandler<TestCommand> for TestHandler {
        type Output = i32;
        type Error = String;

        async fn handle(&self, cmd: TestCommand) -> Result<Self::Output, Self::Error> {
            Ok(cmd.value * 2)
        }
    }

    #[tokio::test]
    async fn test_command_handler() {
        let handler = TestHandler;
        let cmd = TestCommand { value: 21 };
        let result = handler.handle(cmd).await.unwrap();
        assert_eq!(result, 42);
    }
}
