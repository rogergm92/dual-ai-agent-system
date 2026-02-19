import {
  CostExplorerClient,
  GetCostAndUsageCommand,
  GetCostAndUsageCommandInput,
  GroupDefinition,
} from '@aws-sdk/client-cost-explorer';

const client = new CostExplorerClient({ region: process.env.AWS_REGION || 'us-east-1' });

export interface CostQueryResult {
  services: Array<{
    service: string;
    amount: number;
  }>;
  total: number;
  startDate: string;
  endDate: string;
}

/**
 * Queries AWS Cost Explorer for costs filtered by project tags
 * Groups costs by AWS service
 */
export async function queryCostExplorer(
  startDate: string,
  endDate: string,
  tags: Record<string, string>
): Promise<CostQueryResult> {
  try {
    console.log('Querying Cost Explorer:', {
      startDate,
      endDate,
      tags,
    });

    // Build tag filter
    const tagFilters = Object.entries(tags).map(([key, value]) => ({
      Tags: {
        Key: key,
        Values: [value],
      },
    }));

    const groupDefinition: GroupDefinition = {
      Type: 'DIMENSION',
      Key: 'SERVICE',
    };

    // Build filter - only use And if there are multiple filters
    let filter;
    if (tagFilters.length === 0) {
      filter = undefined; // No filter
    } else if (tagFilters.length === 1) {
      filter = tagFilters[0]; // Single filter, no And wrapper
    } else {
      filter = { And: tagFilters }; // Multiple filters, use And
    }

    const input: GetCostAndUsageCommandInput = {
      TimePeriod: {
        Start: startDate,
        End: endDate,
      },
      Granularity: 'MONTHLY',
      Metrics: ['UnblendedCost'],
      GroupBy: [groupDefinition],
      Filter: filter,
    };

    const command = new GetCostAndUsageCommand(input);
    const response = await client.send(command);

    console.log('Cost Explorer response received:', {
      resultCount: response.ResultsByTime?.length || 0,
    });

    // Process results
    const serviceMap = new Map<string, number>();
    let total = 0;

    if (response.ResultsByTime && response.ResultsByTime.length > 0) {
      for (const result of response.ResultsByTime) {
        if (result.Groups) {
          for (const group of result.Groups) {
            const serviceName = group.Keys?.[0] || 'Unknown';
            const amount = parseFloat(group.Metrics?.UnblendedCost?.Amount || '0');
            
            const currentAmount = serviceMap.get(serviceName) || 0;
            serviceMap.set(serviceName, currentAmount + amount);
            total += amount;
          }
        }
      }
    }

    // Convert to array format
    const services = Array.from(serviceMap.entries()).map(([service, amount]) => ({
      service,
      amount: Math.round(amount * 100) / 100, // Round to 2 decimal places
    }));

    // Sort by amount descending
    services.sort((a, b) => b.amount - a.amount);

    console.log('Cost data processed:', {
      serviceCount: services.length,
      total: Math.round(total * 100) / 100,
    });

    return {
      services,
      total: Math.round(total * 100) / 100,
      startDate,
      endDate,
    };
  } catch (error) {
    console.error('Cost Explorer query failed:', {
      error: (error as Error).message,
      stack: (error as Error).stack,
    });
    throw new Error(`Failed to query Cost Explorer: ${(error as Error).message}`);
  }
}

/**
 * Gets date range for the specified period
 */
export function getDateRange(period: 'current_month' | 'last_7_days' | 'last_30_days'): {
  startDate: string;
  endDate: string;
} {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  let startDate: Date;
  let endDate: Date = today;

  switch (period) {
    case 'current_month':
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case 'last_7_days':
      startDate = new Date(today);
      startDate.setDate(startDate.getDate() - 7);
      break;
    case 'last_30_days':
      startDate = new Date(today);
      startDate.setDate(startDate.getDate() - 30);
      break;
    default:
      throw new Error(`Invalid period: ${period}`);
  }

  // Format as YYYY-MM-DD
  const formatDate = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  return {
    startDate: formatDate(startDate),
    endDate: formatDate(endDate),
  };
}
