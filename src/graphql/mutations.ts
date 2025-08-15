// graphql/mutations.ts - Updated to update chat's updated_at when sending a message
import { gql } from '@apollo/client';

export const CREATE_CHAT = gql`
  mutation CreateChat($title: String!, $userId: uuid!) {
    insert_chats_one(object: { 
      title: $title, 
      user_id: $userId 
    }) {
      id
      title
      created_at
      updated_at
      user_id
    }
  }
`;

export const SEND_MESSAGE = gql`
  mutation SendMessage($content: String!, $chat_id: uuid!, $user_id: uuid!, $is_ai: Boolean!) {
    insert_messages_one(object: {
      content: $content,
      chat_id: $chat_id,
      user_id: $user_id,
      is_ai: $is_ai
    }) {
      id
      content
      user_id
      chat_id
      created_at
      is_ai
    }
    update_chats_by_pk(
      pk_columns: { id: $chat_id }, 
      _set: { updated_at: "now()" }
    ) {
      id
      updated_at
    }
  }
`;