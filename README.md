# TaskFlow – Student Assignment Management System

TaskFlow is a serverless web application designed to help students manage their academic assignments, deadlines, priorities and progress through a centralized dashboard.

## Features

- Student authentication and account management.
- Create, view, update and delete assignments.
- Track assignment status and priority.
- Store assignment data in a cloud database.
- User-specific assignment management.
- Responsive web interface.

## Technology Stack

### Frontend
- HTML5
- CSS3
- JavaScript

### Backend
- AWS Lambda
- Node.js
- Amazon API Gateway

### Database
- Amazon DynamoDB

### Authentication
- Amazon Cognito

### Hosting and Monitoring
- Amazon S3
- Amazon CloudWatch

## Architecture

1. Amazon S3 hosts the frontend application.
2. Amazon Cognito handles student authentication.
3. API Gateway receives frontend API requests.
4. AWS Lambda processes backend operations.
5. DynamoDB stores assignment records.
6. CloudWatch monitors execution and application logs.

## Project Structure

```text
Student-Assignment-Management/
├── backend/
│   └── lambda.js
├── app.js
├── index.html
├── style.css
├── .gitignore
└── README.md
```

## API Operations

| Method | Operation |
|---|---|
| GET | Retrieve assignments |
| POST | Create an assignment |
| PUT | Update an assignment |
| DELETE | Delete an assignment |

## Deployment

The frontend is hosted using Amazon S3 Static Website Hosting. Backend operations are handled through AWS Lambda and API Gateway.

## Learning Outcomes

This project demonstrates practical experience with serverless architecture, cloud database integration, authentication, REST API operations and cloud deployment.

## Author

**Sayan Mitra**

BCA Student  
Bengal Institute of Technology

## License

This project is available for educational and portfolio purposes.
