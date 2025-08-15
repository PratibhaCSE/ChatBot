// services/chatService.ts
interface ChatRequest {
  input: {
    chatId: string;
    message: string;
  };
}

interface N8nResponse {
  role?: string;
  content?: string;
  message?: string;
  response?: string;
  text?: string;
  reply?: string;
  output?: string;
  data?: any;
}

export class ChatService {
  private static readonly N8N_BASE_URL = 'http://localhost:5678';
  private static readonly WEBHOOK_PATHS = [
    '/webhook/chatbot',
    '/webhook-test/chatbot',
    '/api/v1/webhook/chatbot'
  ];
  
  private static workingWebhookUrl: string | null = null;
  private static lastConnectionCheck: number = 0;
  private static connectionStatus: boolean = false;

  // Check if n8n is running with timeout
  static async checkN8nConnection(): Promise<boolean> {
    const now = Date.now();
    
    // Cache connection status for 5 seconds to avoid spam
    if (now - this.lastConnectionCheck < 5000) {
      console.log('🔄 Using cached connection status:', this.connectionStatus);
      return this.connectionStatus;
    }

    console.log('🔍 Checking n8n connection...');
    
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 second timeout

      const response = await fetch(this.N8N_BASE_URL, {
        method: 'HEAD',
        signal: controller.signal,
        mode: 'cors'
      });

      clearTimeout(timeoutId);
      
      this.connectionStatus = response.status === 200 || response.status === 401 || response.status === 404;
      this.lastConnectionCheck = now;
      
      console.log(this.connectionStatus ? '✅ n8n is running' : '❌ n8n returned unexpected status:', response.status);
      return this.connectionStatus;
    } catch (error) {
      this.connectionStatus = false;
      this.lastConnectionCheck = now;
      
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          console.log('❌ n8n connection timeout (>3s)');
        } else {
          console.log('❌ Cannot connect to n8n:', error.message);
        }
      }
      return false;
    }
  }

  // Find working webhook URL
  static async findWorkingWebhookUrl(): Promise<string | null> {
    if (this.workingWebhookUrl) {
      console.log('🔄 Using cached webhook URL:', this.workingWebhookUrl);
      return this.workingWebhookUrl;
    }

    console.log('🔍 Looking for active webhooks...');

    for (const path of this.WEBHOOK_PATHS) {
      const url = this.N8N_BASE_URL + path;
      
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000);

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: { chatId: 'test', message: 'connection test' }
          }),
          signal: controller.signal,
          mode: 'cors'
        });

        clearTimeout(timeoutId);

        // If we get any response (not 404), the webhook exists
        if (response.status !== 404) {
          console.log(`✅ Found active webhook: ${url} (status: ${response.status})`);
          this.workingWebhookUrl = url;
          return url;
        }
      } catch (error) {
        console.log(`❌ ${url} not accessible:`, error instanceof Error ? error.message : 'Unknown error');
      }
    }

    console.log('❌ No active webhooks found');
    return null;
  }

  static async sendMessage(
    message: string, 
    chatId: string, 
    userId: string
  ): Promise<string> {
    console.log('🚀 ChatService.sendMessage called with:', { message, chatId, userId });
    
    // Check if n8n is running
    const isN8nRunning = await this.checkN8nConnection();
    if (!isN8nRunning) {
      throw new Error(
        'Cannot connect to n8n server. Please make sure:\n' +
        '1. n8n is running (run "npx n8n" in terminal)\n' +
        '2. n8n is accessible at http://localhost:5678\n' +
        '3. CORS is properly configured'
      );
    }

    // Find working webhook
    const webhookUrl = await this.findWorkingWebhookUrl();
    if (!webhookUrl) {
      throw new Error(
        'No active webhooks found. Please:\n' +
        '1. Open http://localhost:5678\n' +
        '2. Create a workflow with a Webhook trigger\n' +
        '3. Set webhook path to "chatbot"\n' +
        '4. Activate the workflow'
      );
    }
    
    try {
      const requestBody: ChatRequest = {
        input: { chatId, message }
      };

      console.log(`📤 Sending to: ${webhookUrl}`, requestBody);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hasura-user-id': userId
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
        mode: 'cors'
      });

      clearTimeout(timeoutId);

      console.log(`📥 Response: ${response.status} ${response.statusText}`);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Webhook error:', errorText);
        
        if (response.status === 404) {
          // Reset working URL cache
          this.workingWebhookUrl = null;
          throw new Error('Webhook not found. The workflow may have been deactivated.');
        }
        
        throw new Error(`Webhook returned error ${response.status}: ${errorText}`);
      }

      const responseText = await response.text();
      console.log('📄 Raw response:', responseText);
      
      // Check for empty response first
      if (!responseText || !responseText.trim()) {
        throw new Error('Received empty response from AI service. Please check your n8n workflow configuration.');
      }
      
      let data: N8nResponse;
      try {
        data = JSON.parse(responseText);
        console.log('✅ Parsed JSON response:', data);
      } catch (parseError) {
        // If response is not JSON, treat as plain text
        console.log('📝 Text response (not JSON):', responseText);
        if (responseText.trim().length > 0) {
          return responseText.trim();
        } else {
          throw new Error('Received empty text response from AI service.');
        }
      }

      // Enhanced content extraction for OpenAI API response format
      const extractContent = (obj: any): string | null => {
        if (!obj) return null;
        
        // Direct string
        if (typeof obj === 'string' && obj.trim()) {
          return obj.trim();
        }
        
        // Direct content properties
        if (obj.content && typeof obj.content === 'string') {
          return obj.content.trim();
        }
        
        // Common response fields
        const fields = ['message', 'response', 'text', 'reply', 'output'];
        for (const field of fields) {
          if (obj[field] && typeof obj[field] === 'string' && obj[field].trim()) {
            return obj[field].trim();
          }
        }
        
        // Handle arrays (like OpenAI choices)
        if (Array.isArray(obj)) {
          for (const item of obj) {
            const result = extractContent(item);
            if (result) return result;
          }
        }
        
        // Handle nested objects
        if (typeof obj === 'object') {
          // Check common nested paths
          const nestedPaths = [
            obj.choices?.[0]?.message?.content,
            obj.choices?.[0]?.text,
            obj.data?.content,
            obj.data?.message,
            obj.result?.content,
            obj.output?.content
          ];
          
          for (const path of nestedPaths) {
            if (path && typeof path === 'string' && path.trim()) {
              return path.trim();
            }
          }
          
          // Recursively search all object properties
          for (const [key, value] of Object.entries(obj)) {
            if (key !== 'id' && key !== 'created' && key !== 'model') { // Skip metadata
              const result = extractContent(value);
              if (result) return result;
            }
          }
        }
        
        return null;
      };

      const content = extractContent(data);

      if (!content) {
        console.error('❌ No valid content found in response:', data);
        throw new Error(
          `AI service responded but returned no usable content. ` +
          `Response structure: ${JSON.stringify(data, null, 2)}. ` +
          `Please check your n8n workflow output format.`
        );
      }

      console.log('✅ Extracted content:', content);
      return content.trim();

    } catch (error) {
      console.error('❌ Send message error:', error);
      
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new Error('Request timeout. The AI service took too long to respond.');
        }
        // Re-throw our custom errors as-is
        throw error;
      }
      
      throw new Error('Unknown error occurred while sending message');
    }
  }

  // Debug method to test everything
  static async debugConnection(): Promise<void> {
    console.log('🛠 === N8N CONNECTION DEBUG ===');
    
    console.log('1. Testing base n8n connection...');
    const isRunning = await this.checkN8nConnection();
    console.log(`   Result: ${isRunning ? '✅ Connected' : '❌ Failed'}`);
    
    if (!isRunning) {
      console.log('❌ n8n is not running. Please run: npx n8n');
      return;
    }

    console.log('2. Looking for webhooks...');
    const webhook = await this.findWorkingWebhookUrl();
    console.log(`   Result: ${webhook ? '✅ Found: ' + webhook : '❌ No webhooks found'}`);
    
    if (!webhook) {
      console.log('❌ No webhooks found. Please create a workflow with a webhook trigger.');
      return;
    }

    console.log('3. Testing webhook...');
    try {
      const result = await this.sendMessage('Debug test', 'debug-chat', 'debug-user');
      console.log('✅ Webhook test successful:', result);
    } catch (error) {
      console.log('❌ Webhook test failed:', error);
    }
  }

  // Clear cache method for troubleshooting
  static clearCache(): void {
    this.workingWebhookUrl = null;
    this.lastConnectionCheck = 0;
    this.connectionStatus = false;
    console.log('🧹 Cache cleared');
  }
}