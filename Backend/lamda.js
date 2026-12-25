
import { randomUUID } from "node:crypto";

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";

import {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
  DeleteCommand,
  UpdateCommand
} from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const dynamodb = DynamoDBDocumentClient.from(client);

const TABLE_NAME = process.env.TABLE_NAME || "TaskFlowData";

export const handler = async (event) => {
  try {
    const method = event.requestContext?.http?.method;
    const path = event.rawPath || event.requestContext?.http?.path;

    const userId =
      event.requestContext?.authorizer?.jwt?.claims?.sub;

    const itemId = event.pathParameters?.itemId;

    console.log("DEBUG ROUTE:", JSON.stringify({
      method,
      path,
      itemId,
      pathParameters: event.pathParameters
    }));

    if (!userId) {
      return {
        statusCode: 401,
        body: JSON.stringify({
          message: "Unauthorized"
        })
      };
    }

    // GET: Fetch all assignments
    if (method === "GET" && path.endsWith("/items")) {
      const result = await dynamodb.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: "userId = :userId",
          ExpressionAttributeValues: {
            ":userId": userId
          }
        })
      );

      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          items: result.Items || []
        })
      };
    }

    // POST: Create assignment
    if (method === "POST" && path.endsWith("/items")) {
      const data = JSON.parse(event.body || "{}");

      const item = {
        ...data,
        userId,
        ItemId: randomUUID(),
        createdAt: new Date().toISOString()
      };

      await dynamodb.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: item
        })
      );

      return {
        statusCode: 201,
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: "Assignment created successfully",
          item
        })
      };
    }

    // PUT: Update assignment
    if (method === "PUT" && itemId) {
      const data = JSON.parse(event.body || "{}");

      const result = await dynamodb.send(
        new UpdateCommand({
          TableName: TABLE_NAME,
          Key: {
            userId,
            ItemId: itemId
          },
          UpdateExpression:
            "SET #title = :title, #subject = :subject, #deadline = :deadline, #priority = :priority, #status = :status, #description = :description",
          ExpressionAttributeNames: {
            "#title": "title",
            "#subject": "subject",
            "#deadline": "deadline",
            "#priority": "priority",
            "#status": "status",
            "#description": "description"
          },
          ExpressionAttributeValues: {
            ":title": data.title,
            ":subject": data.subject,
            ":deadline": data.deadline,
            ":priority": data.priority,
            ":status": data.status,
            ":description": data.description || ""
          },
          ConditionExpression: "attribute_exists(ItemId)",
          ReturnValues: "ALL_NEW"
        })
      );

      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: "Assignment updated successfully",
          item: result.Attributes
        })
      };
    }

    // DELETE: Delete assignment
    if (method === "DELETE" && itemId) {
      await dynamodb.send(
        new DeleteCommand({
          TableName: TABLE_NAME,
          Key: {
            userId,
            ItemId: itemId
          },
          ConditionExpression: "attribute_exists(ItemId)"
        })
      );

      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: "Assignment deleted successfully"
        })
      };
    }

    return {
      statusCode: 404,
      body: JSON.stringify({
        message: "Route not found",
        method,
        path,
        itemId
      })
    };

  } catch (error) {
    console.error("TaskFlow API error:", error);

    return {
      statusCode:
        error.name === "ConditionalCheckFailedException" ? 404 : 500,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: error.message
      })
    };
  }
};
