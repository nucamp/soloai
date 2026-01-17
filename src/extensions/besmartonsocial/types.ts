export interface Post {
  title?: string;
  author: string;
  content: string;
}

// Define the custom event type
export interface GeneratePostEvent extends CustomEvent {
  detail: string;
}

export type { Post as Tweet };
