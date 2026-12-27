from fastapi import FastAPI

# Create the FastAPI application.
app = FastAPI(
    title="QueueLess ML Service",
    description="Machine learning service for queue wait-time predictions.",
    version="1.0.0",
)


# Health-check endpoint.
@app.get("/health")
def health_check():
    return {
        "success": True,
        "message": "QueueLess ML service is running.",
    }